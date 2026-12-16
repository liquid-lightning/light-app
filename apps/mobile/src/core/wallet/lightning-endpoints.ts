import type { LightningSetup } from '@repo/wallet-core'
import {
  LIQUID_MAINNET_CHAIN_ID,
  LIQUID_REGTEST_CHAIN_ID,
  LIQUID_TESTNET_CHAIN_ID,
} from '@repo/wallet-rpc'

import { Config } from '@/config'

const CHAIN_IDS = {
  liquid: LIQUID_MAINNET_CHAIN_ID,
  'liquid-testnet': LIQUID_TESTNET_CHAIN_ID,
  'liquid-regtest': LIQUID_REGTEST_CHAIN_ID,
} as const

/**
 * Where the ember credentials come from: for now the development config
 * (`LIGHTNING_EMBER_*`, all or none). The one place to replace when they are
 * delivered per user. Undefined without them: Lightning is unavailable.
 */
function readLightningSetup(): LightningSetup | undefined {
  const {
    LIGHTNING_EMBER_URL: url,
    LIGHTNING_EMBER_NETWORK: network,
    LIGHTNING_EMBER_CA_PEM: caPem,
    LIGHTNING_EMBER_APP_CERT_PEM: appCertPem,
    LIGHTNING_EMBER_APP_KEY_PEM: appKeyPem,
  } = Config

  if (!url || !network || !caPem || !appCertPem || !appKeyPem) return undefined

  return { endpoints: { [CHAIN_IDS[network]]: { url, caPem, appCertPem, appKeyPem } } }
}

export const lightningSetup = readLightningSetup()
