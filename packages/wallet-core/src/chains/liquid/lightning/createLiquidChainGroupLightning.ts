import type { ChainGroupLightning, LightningProviderClient } from '../../../lightning/contract'
import { createEmberClient } from '../../../lightning/ember/createEmberClient'
import type { EmberEndpointData } from '../../../lightning/ember/emberTypes'
import type { Clock, LiquidNative } from '../../../ports'
import type { SecureVaultStorage } from '../../../vault/types'
import type { ChainId } from '../../ChainRecord'
import type { TransactionLabels } from '../application/transactionLabels'
import { parseLiquidChainRecord } from '../chains/LiquidChainRecord'
import type { LiquidChainGroup } from '../contract'
import type { LiquidAccounts } from '../services/accounts'
import type { LiquidKeyedSend } from '../services/wallet'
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

/** Where a wallet core runs Lightning (`CreateWalletCoreInput.lightning`). */
export type LightningSetup = {
  /** The ember deployment per chain id; a chain without an entry has no Lightning. */
  endpoints: Readonly<Record<ChainId, EmberEndpointData>>
  /** Replaces the ember client (test seam). */
  client?: LightningProviderClient
}

export type LiquidChainGroupLightningDependencies = LightningSetup & {
  accounts: Pick<LiquidAccounts, 'inputOf'>
  chainGroup: Pick<LiquidChainGroup, 'accountRuntime'>
  clock: Clock
  /** The wallet's keyed send, shared with `LiquidWallet.sendTransfer`. */
  keyedSend: LiquidKeyedSend
  labels: TransactionLabels
  lwk: LiquidNative
  /** The vault the ember client keeps its device identities in. */
  storage: () => SecureVaultStorage
}

/**
 * The Liquid chain group's Lightning on ember: each chain's deployment from `endpoints`, the
 * policy asset as ember's `lbtc`, the account secrets of `accounts`, the account's wallet for
 * moves to and from the node, and the Send field's reading (§7.6). `client` replaces ember's.
 */
export function createLiquidChainGroupLightning({
  accounts,
  chainGroup,
  client,
  clock,
  endpoints,
  keyedSend,
  labels,
  lwk,
  storage,
}: LiquidChainGroupLightningDependencies): ChainGroupLightning {
  const accountSecret = createLiquidLightningAccountSecret({ accounts, lwk })

  return {
    assetIds: chain =>
      liquidLightningAssetIds(liquidNativeRawAssetId(lwk, parseLiquidChainRecord(chain))),

    client:
      client ??
      createEmberClient({
        accountSecret: (scope, chain) =>
          accountSecret(scope.accountGroupId, parseLiquidChainRecord(chain)),
        clock,
        deriveNodeMnemonic: (accountMnemonic, derivation) =>
          deriveLightningNodeMnemonic(lwk, accountMnemonic, derivation),
        endpoints,
        native: lwk,
        storage,
      }),

    network: chain => liquidLightningNetwork(parseLiquidChainRecord(chain), endpoints),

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

    toBaseUnits: msatToBaseUnits,

    wallet: createLiquidLightningWallet({ accounts, chainGroup, keyedSend, labels, lwk }),
  }
}
