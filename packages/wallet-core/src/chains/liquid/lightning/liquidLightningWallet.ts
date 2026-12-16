import type { FamilyScope } from '../../../chains/ChainFamilyModule'
import type { LightningWalletSide, LightningWalletTransfer } from '../../../lightning/chainAdapter'
import { LIGHTNING_LABEL_ORIGIN } from '../../../lightning/contract'
import { LightningError } from '../../../lightning/errors'
import type { WalletNative } from '../../../ports'
import { WalletRpcError } from '../../../wallet-rpc/errors'
import { familyFeeOf } from '../../../wallet/familyFee'
import type { KeyedSend } from '../../../wallet/keyedSend'
import { TransactionRefusedError } from '../../../wallet/sentTransactions'
import type { TransactionLabels } from '../../../wallet/transactionLabels'
import type {
  LiquidActivityPage,
  ResolveLiquidWalletAccountInput,
} from '../application/backends/LiquidWalletBackend'
import { LIQUID_FAMILY } from '../chains/LiquidChainRecord'
import type { LiquidAccountRuntime, LiquidTransferInput } from '../contract'
import { parseLiquidAssetId } from '../domain/validation'
import type { LiquidAccounts } from '../services/accounts'
import { toActivityPage, toLiquidTransferFee, toTransferReview } from '../services/walletModels'

export type LiquidLightningWalletDependencies = {
  accounts: Pick<LiquidAccounts, 'inputOf'>
  keyedSend: KeyedSend
  labels: TransactionLabels
  lwk: WalletNative
  runtime: LiquidAccountRuntime
}

/** The scope's wallet input; rejects an unknown account group with `invalid-request`. */
export function lightningAccountInput(
  accounts: Pick<LiquidAccounts, 'inputOf'>,
  { accountGroupId, chain }: FamilyScope<typeof LIQUID_FAMILY>,
): ResolveLiquidWalletAccountInput {
  const input = accounts.inputOf(accountGroupId, chain)

  if (!input) {
    throw new LightningError('invalid-request', `Unknown account group: ${accountGroupId}`)
  }

  return input
}

/**
 * The scope's Liquid wallet for moves to and from its node: sends keyed per scope through the
 * wallet's keyed send, labels with origin `lightning` (plan §4.5), and the unconfidential form
 * of a fresh receive address for the node to pay (T9).
 */
export function createLiquidLightningWallet({
  accounts,
  keyedSend,
  labels,
  lwk,
  runtime,
}: LiquidLightningWalletDependencies): LightningWalletSide<typeof LIQUID_FAMILY> {
  const inputOf = (scope: FamilyScope<typeof LIQUID_FAMILY>) =>
    lightningAccountInput(accounts, scope)
  const transferOf = (
    scope: FamilyScope<typeof LIQUID_FAMILY>,
    { assetId, ...transfer }: LightningWalletTransfer,
  ): LiquidTransferInput => ({
    ...transfer,
    rawAssetId: parseLiquidAssetId(assetId, scope.chain.id).rawAssetId,
  })

  return {
    activityPage: async (scope, cursor, assetId) =>
      labels.labelPage(
        scope.chain.id,
        toActivityPage(
          scope.chain.id,
          await runtime.getActivity(
            inputOf(scope),
            assetId === null ? null : parseLiquidAssetId(assetId, scope.chain.id).rawAssetId,
            cursor,
          ),
        ),
      ),

    inspectSend: async (scope, input) =>
      toTransferReview(await runtime.inspectTransfer(inputOf(scope), transferOf(scope, input))),

    async label(chain, txid, action) {
      await labels.record(chain.id, txid, { action, origin: LIGHTNING_LABEL_ORIGIN })
    },

    // The activity pages are read from the scanned wallet in memory.
    async knownTxids(scope) {
      const txids = new Set<string>()
      let cursor: string | null = null

      do {
        const page: LiquidActivityPage = await runtime.getActivity(inputOf(scope), null, cursor)

        for (const item of page.items) txids.add(item.txid)
        cursor = page.nextCursor
      } while (cursor !== null)

      return txids
    },

    async receiveAddress(scope) {
      const { address } = await runtime.getReceiveAddress(inputOf(scope))

      return new lwk.Address(address).toUnconfidential().toString()
    },

    send: (scope, { fee, idempotencyKey, ...transfer }) => {
      const liquidFee = familyFeeOf(LIQUID_FAMILY, fee)
      const priced = {
        ...transferOf(scope, transfer),
        ...(liquidFee === undefined ? {} : { fee: toLiquidTransferFee(liquidFee) }),
      }

      return keyedSend({
        idempotencyKey,
        rebroadcast: async signed => runtime.rebroadcastTransfer(inputOf(scope), signed.hex),
        scope: JSON.stringify(['lightning', scope.accountGroupId, scope.chain.id]),
        send: async onSigned => runtime.sendTransfer(inputOf(scope), priced, onSigned),
      })
    },

    // Signed, then failed at broadcast without the network refusing it (`KeyedSend`).
    sendMayHaveBroadcast: error =>
      error instanceof WalletRpcError &&
      error.data.stage === 'broadcast' &&
      !(error instanceof TransactionRefusedError),
  }
}
