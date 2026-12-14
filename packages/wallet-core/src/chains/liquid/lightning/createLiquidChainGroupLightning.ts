import type { ChainGroupLightning, LightningSetup } from '../../../lightning/contract'
import type { LiquidNative } from '../../../ports'
import { createLwkNetwork } from '../adapters/lwk/createLwkNetwork'
import {
  LIQUID_NETWORK_KINDS,
  type LiquidChainRecord,
  type LiquidNetworkKind,
  parseLiquidChainRecord,
} from '../chains/LiquidChainRecord'
import type { LiquidChainGroup } from '../contract'
import type { LiquidAccounts } from '../services/accounts'
import { WRAPPED_NATIVE_ASSET } from './assetInvoice'
import { createLiquidLightningAccountSecret, lightningAccountInput } from './liquidLightningKeys'
import { readLiquidPaymentInput } from './paymentInput'

/**
 * Per Liquid network: the name a CLN node reports (`getinfo.network`), the BOLT11 prefix and
 * whether it is a test network. Prefixes from ember's dashboard (`dashboard/ui.py:82-93`).
 */
const LIQUID_LIGHTNING_NETWORKS: Record<
  LiquidNetworkKind,
  { expectedNetwork: string; invoicePrefix: string; isTestNetwork: boolean }
> = {
  [LIQUID_NETWORK_KINDS.MAINNET]: {
    expectedNetwork: 'liquid',
    invoicePrefix: 'lnex',
    isTestNetwork: false,
  },
  [LIQUID_NETWORK_KINDS.TESTNET]: {
    expectedNetwork: 'liquid-testnet',
    invoicePrefix: 'lntex',
    isTestNetwork: true,
  },
  [LIQUID_NETWORK_KINDS.REGTEST]: {
    expectedNetwork: 'liquid-regtest',
    invoicePrefix: 'lnert',
    isTestNetwork: true,
  },
}

export type LiquidChainGroupLightningDependencies = LightningSetup & {
  accounts: Pick<LiquidAccounts, 'inputOf'>
  chainGroup: Pick<LiquidChainGroup, 'accountRuntime'>
  lwk: LiquidNative
}

/**
 * The Liquid chain group's Lightning: the chains `endpoints` names, the native asset as the
 * provider's `lbtc`, the account secrets of `accounts`, and the Send field's reading (§7.6).
 */
export function createLiquidChainGroupLightning({
  accounts,
  chainGroup: { accountRuntime },
  endpoints,
  lwk,
  provider,
  registrar,
}: LiquidChainGroupLightningDependencies): ChainGroupLightning {
  const accountSecret = createLiquidLightningAccountSecret({ accounts, lwk })
  const nativeRawAssetIdOf = (chain: LiquidChainRecord): string =>
    createLwkNetwork(lwk, chain).policyAsset().toString()

  return {
    accountSecret: (scope, chain) =>
      accountSecret(scope.accountGroupId, parseLiquidChainRecord(chain)),

    assetIds(record) {
      const nativeRawAssetId = nativeRawAssetIdOf(parseLiquidChainRecord(record))

      return {
        nativeRawAssetId,
        toProvider: rawAssetId =>
          rawAssetId === nativeRawAssetId ? WRAPPED_NATIVE_ASSET : rawAssetId,
        toRaw: providerAssetId =>
          providerAssetId === WRAPPED_NATIVE_ASSET
            ? nativeRawAssetId
            : providerAssetId.toLowerCase(),
      }
    },

    network(record) {
      const endpoint = endpoints[record.id]

      if (!endpoint) return null

      const { expectedNetwork, isTestNetwork } =
        LIQUID_LIGHTNING_NETWORKS[parseLiquidChainRecord(record).settings.network]

      return { endpoint, expectedNetwork, isTestNetwork }
    },

    provider,

    readPaymentInput(scope, record, text, decode) {
      const chain = parseLiquidChainRecord(record)

      return readLiquidPaymentInput(text, {
        decode,
        invoicePrefix: LIQUID_LIGHTNING_NETWORKS[chain.settings.network].invoicePrefix,
        nativeRawAssetId: nativeRawAssetIdOf(chain),
        parseAddress: async value =>
          accountRuntime.parseAddress(
            lightningAccountInput(accounts, scope.accountGroupId, chain),
            value,
          ),
      })
    },

    registrar,
  }
}
