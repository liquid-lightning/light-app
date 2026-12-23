import type { FamilyScope } from '../../../chains/ChainFamilyModule'
import type { LightningWalletSide, LightningWalletTransfer } from '../../../lightning/chainAdapter'
import { LIGHTNING_LABEL_ORIGIN } from '../../../lightning/contract'
import { LightningError } from '../../../lightning/errors'
import type { WalletNative } from '../../../ports'
import { WalletRpcError } from '../../../wallet-rpc/errors'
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
import { toActivityPage, toTransferReview } from '../services/walletModels'

export type LiquidLightningWalletDependencies = {
  accounts: Pick<LiquidAccounts, 'inputOf'>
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
 * The scope's Liquid wallet for moves to and from its node: sends whose signed transaction the
 * caller keeps before it goes out, labels with origin `lightning` (plan §4.5), and the
 * unconfidential form of a fresh receive address for the node to pay (T9).
 */
export function createLiquidLightningWallet({
  accounts,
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

    broadcast: async (scope, signed) => runtime.rebroadcastTransfer(inputOf(scope), signed.hex),

    send: async (scope, transfer, onSigned) =>
      runtime.sendTransfer(inputOf(scope), transferOf(scope, transfer), onSigned),

    // Signed, then failed at broadcast without the network refusing it.
    sendMayHaveBroadcast: error =>
      error instanceof WalletRpcError &&
      error.data.stage === 'broadcast' &&
      !(error instanceof TransactionRefusedError),
  }
}
