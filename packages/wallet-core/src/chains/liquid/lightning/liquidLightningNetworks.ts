import type { LightningNetwork } from '../../../lightning/chainAdapter'
import {
  LIQUID_NETWORK_KINDS,
  type LiquidChainRecord,
  type LiquidNetworkKind,
} from '../chains/LiquidChainRecord'

/** Liquid's one-minute blocks. */
const LIQUID_BLOCK_INTERVAL_SECS = 60

/**
 * The Lightning network of each Liquid network kind: the names its nodes report
 * (`ember/dev/.env.example:30`) and the BOLT11 prefixes (ember's `dashboard/ui.py:82-93`).
 */
export const LIQUID_LIGHTNING_NETWORKS: Readonly<Record<LiquidNetworkKind, LightningNetwork>> = {
  [LIQUID_NETWORK_KINDS.MAINNET]: {
    blockIntervalSecs: LIQUID_BLOCK_INTERVAL_SECS,
    expectedNetwork: 'liquid',
    invoicePrefix: 'lnex',
    isTestNetwork: false,
  },
  [LIQUID_NETWORK_KINDS.TESTNET]: {
    blockIntervalSecs: LIQUID_BLOCK_INTERVAL_SECS,
    expectedNetwork: 'liquid-testnet',
    invoicePrefix: 'lntex',
    isTestNetwork: true,
  },
  [LIQUID_NETWORK_KINDS.REGTEST]: {
    blockIntervalSecs: LIQUID_BLOCK_INTERVAL_SECS,
    expectedNetwork: 'liquid-regtest',
    invoicePrefix: 'lnert',
    isTestNetwork: true,
  },
}

/** The Lightning network `chain` runs on, by its network kind. */
export function liquidLightningNetwork(chain: LiquidChainRecord): LightningNetwork {
  return LIQUID_LIGHTNING_NETWORKS[chain.settings.network]
}
