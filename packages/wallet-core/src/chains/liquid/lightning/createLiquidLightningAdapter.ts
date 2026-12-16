import type { LightningChainAdapter } from '../../../lightning/chainAdapter'
import { msatToBaseUnits } from '../../../lightning/msat'
import type { WalletNative } from '../../../ports'
import type { KeyedSend } from '../../../wallet/keyedSend'
import type { TransactionLabels } from '../../../wallet/transactionLabels'
import type { LIQUID_FAMILY } from '../chains/LiquidChainRecord'
import type { LiquidAccountRuntime } from '../contract'
import type { LiquidAccounts } from '../services/accounts'
import { liquidLightningAssetIds } from './liquidLightningAssets'
import { liquidLightningNetwork } from './liquidLightningNetworks'
import { createLiquidLightningWallet, lightningAccountInput } from './liquidLightningWallet'

export type LiquidLightningAdapterDependencies = {
  accounts: Pick<LiquidAccounts, 'inputOf'>
  /** The wallet's keyed send, shared with `WalletCore.wallet.sendTransfer`. */
  keyedSend: KeyedSend
  labels: TransactionLabels
  lwk: WalletNative
  runtime: LiquidAccountRuntime
}

/**
 * The Liquid family's chain parts of Lightning: each network kind's Lightning network, the policy
 * asset as the provider names it, the account's wallet for moves to and from the node, and the
 * Send field's address rules (§7.6). One base unit of any Liquid asset is 1000 msat.
 */
export function createLiquidLightningAdapter({
  accounts,
  keyedSend,
  labels,
  lwk,
  runtime,
}: LiquidLightningAdapterDependencies): LightningChainAdapter<typeof LIQUID_FAMILY> {
  return {
    assetIds: chain => liquidLightningAssetIds(lwk, chain),
    network: liquidLightningNetwork,
    sendInput: {
      readAddress: async (scope, text) =>
        runtime.parseAddress(lightningAccountInput(accounts, scope), text),
      uriSchemes: ['liquidnetwork', 'bitcoin'],
    },
    toBaseUnits: msatToBaseUnits,
    wallet: createLiquidLightningWallet({ accounts, keyedSend, labels, lwk, runtime }),
  }
}
