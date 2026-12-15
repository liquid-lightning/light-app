import type { LightningNetwork, ProviderEndpoint } from '../../../lightning/contract'
import type { ChainId } from '../../ChainRecord'
import {
  LIQUID_NETWORK_KINDS,
  type LiquidChainRecord,
  type LiquidNetworkKind,
} from '../chains/LiquidChainRecord'
import { createEmberEndpoint } from './ember/emberTypes'

export type LiquidLightningNetworkKind = {
  /** What the node reports (`getinfo.network`); ember runs one of these per deployment. */
  expectedNetwork: string
  /** The network's BOLT11 prefix. */
  invoicePrefix: string
  isTestNetwork: boolean
}

/**
 * Per Liquid network: the names ember accepts (`ember/dev/.env.example:30`) and the BOLT11
 * prefixes of ember's dashboard (`dashboard/ui.py:82-93`).
 */
export const LIQUID_LIGHTNING_NETWORKS: Readonly<
  Record<LiquidNetworkKind, LiquidLightningNetworkKind>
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

/**
 * Where `chain`'s Lightning runs: the service in its own settings (user-added networks), else the
 * app's endpoint for its id; null when it has neither.
 */
export function liquidLightningNetwork(
  chain: LiquidChainRecord,
  endpoints: Readonly<Record<ChainId, ProviderEndpoint>>,
): LightningNetwork | null {
  const { lightning, network } = chain.settings
  const endpoint = lightning ? createEmberEndpoint(lightning) : endpoints[chain.id]

  if (!endpoint) return null

  const { expectedNetwork, isTestNetwork } = LIQUID_LIGHTNING_NETWORKS[network]

  return { endpoint, expectedNetwork, isTestNetwork }
}
