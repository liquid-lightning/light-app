import {
  LIGHTNING_LABEL_ORIGIN,
  type LightningScope,
  type LightningWalletSide,
} from '../../../lightning/contract'
import type { WalletNative } from '../../../ports'
import { WalletRpcError } from '../../../wallet-rpc/errors'
import { TransactionRefusedError } from '../adapters/lwk/wallet/sentTransactions'
import type { TransactionLabels } from '../application/transactionLabels'
import { parseLiquidChainRecord } from '../chains/LiquidChainRecord'
import type { LiquidChainGroup } from '../contract'
import type { LiquidAccounts } from '../services/accounts'
import type { LiquidKeyedSend } from '../services/wallet'
import { lightningAccountInput } from './liquidLightningKeys'

export type LiquidLightningWalletDependencies = {
  accounts: Pick<LiquidAccounts, 'inputOf'>
  chainGroup: Pick<LiquidChainGroup, 'accountRuntime'>
  keyedSend: LiquidKeyedSend
  labels: TransactionLabels
  lwk: WalletNative
}

/**
 * The scope's Liquid wallet for moves to and from its node: sends keyed per scope through the
 * wallet's keyed send, labels with origin `lightning` (plan §4.5), and the unconfidential form
 * of a fresh receive address for the node to pay (T9).
 */
export function createLiquidLightningWallet({
  accounts,
  chainGroup: { accountRuntime },
  keyedSend,
  labels,
  lwk,
}: LiquidLightningWalletDependencies): LightningWalletSide {
  const inputOf = (scope: LightningScope, chain: unknown) =>
    lightningAccountInput(accounts, scope.accountGroupId, parseLiquidChainRecord(chain))

  return {
    async activityPage(scope, chain, cursor, rawAssetId) {
      const [page, labelsByTxid] = await Promise.all([
        accountRuntime.getActivity(inputOf(scope, chain), rawAssetId, cursor),
        labels.read(),
      ])

      return {
        ...page,
        items: page.items.map(item =>
          labelsByTxid[item.txid] === undefined
            ? item
            : { ...item, label: labelsByTxid[item.txid] },
        ),
      }
    },

    inspectSend: async (scope, chain, input) =>
      accountRuntime.inspectTransfer(inputOf(scope, chain), input),

    async label(txid, action) {
      await labels.record(txid, { action, origin: LIGHTNING_LABEL_ORIGIN })
    },

    async receiveAddress(scope, chain) {
      const { address } = await accountRuntime.getReceiveAddress(inputOf(scope, chain))

      return new lwk.Address(address).toUnconfidential().toString()
    },

    send: (scope, chain, transfer) =>
      keyedSend({
        account: async () => inputOf(scope, chain),
        scope: JSON.stringify(['lightning', scope.accountGroupId, scope.chainId]),
        transfer,
      }),

    // Signed, then failed at broadcast without the network refusing it (`LiquidWallet.sendTransfer`).
    sendMayHaveBroadcast: error =>
      error instanceof WalletRpcError &&
      error.data.stage === 'broadcast' &&
      !(error instanceof TransactionRefusedError),
  }
}
