import type { ChainGroupLightning, LightningSetup } from '../../../lightning/contract'
import type { LiquidNative } from '../../../ports'
import type { TransactionLabels } from '../application/transactionLabels'
import { parseLiquidChainRecord } from '../chains/LiquidChainRecord'
import type { LiquidChainGroup } from '../contract'
import type { LiquidAccounts } from '../services/accounts'
import type { LiquidKeyedSend } from '../services/wallet'
import { createEmberNodeProvider } from './ember/createEmberNodeProvider'
import { createEmberRegistrar } from './ember/createEmberRegistrar'
import { liquidLightningAssetIds, liquidNativeRawAssetId } from './liquidLightningAssets'
import {
  createLiquidLightningAccountSecret,
  deriveLightningNodeMnemonic,
  lightningAccountInput,
} from './liquidLightningKeys'
import { LIQUID_LIGHTNING_NETWORKS, liquidLightningNetwork } from './liquidLightningNetworks'
import { createLiquidLightningWallet } from './liquidLightningWallet'
import { readLiquidPaymentInput } from './paymentInput'
import { msatToBaseUnits } from './units'

export type LiquidChainGroupLightningDependencies = LightningSetup & {
  accounts: Pick<LiquidAccounts, 'inputOf'>
  chainGroup: Pick<LiquidChainGroup, 'accountRuntime'>
  /** The wallet's keyed send, shared with `LiquidWallet.sendTransfer`. */
  keyedSend: LiquidKeyedSend
  labels: TransactionLabels
  lwk: LiquidNative
}

/**
 * The Liquid chain group's Lightning on ember: each chain's service (its own settings, else
 * `endpoints`), the policy asset as ember's `lbtc`, the account secrets of `accounts`, the
 * account's wallet for moves to and from the node, and the Send field's reading (§7.6).
 * `registrar` and `provider` replace ember's.
 */
export function createLiquidChainGroupLightning({
  accounts,
  chainGroup,
  endpoints,
  keyedSend,
  labels,
  lwk,
  provider = createEmberNodeProvider({ native: lwk }),
  registrar = createEmberRegistrar({
    deriveNodeMnemonic: (accountMnemonic, derivation) =>
      deriveLightningNodeMnemonic(lwk, accountMnemonic, derivation),
    native: lwk,
  }),
}: LiquidChainGroupLightningDependencies): ChainGroupLightning {
  const accountSecret = createLiquidLightningAccountSecret({ accounts, lwk })

  return {
    accountSecret: (scope, chain) =>
      accountSecret(scope.accountGroupId, parseLiquidChainRecord(chain)),

    assetIds: chain =>
      liquidLightningAssetIds(liquidNativeRawAssetId(lwk, parseLiquidChainRecord(chain))),

    network: chain => liquidLightningNetwork(parseLiquidChainRecord(chain), endpoints),

    provider,

    readPaymentInput(scope, record, text, decode) {
      const chain = parseLiquidChainRecord(record)

      return readLiquidPaymentInput(text, {
        decode,
        invoicePrefix: LIQUID_LIGHTNING_NETWORKS[chain.settings.network].invoicePrefix,
        nativeRawAssetId: liquidNativeRawAssetId(lwk, chain),
        parseAddress: async value =>
          chainGroup.accountRuntime.parseAddress(
            lightningAccountInput(accounts, scope.accountGroupId, chain),
            value,
          ),
      })
    },

    registrar,

    toBaseUnits: msatToBaseUnits,

    wallet: createLiquidLightningWallet({ accounts, chainGroup, keyedSend, labels, lwk }),
  }
}
