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
 * (`LIGHTNING_EMBER_*`, all or none; each a list with one entry per network). The
 * one place to replace when they are delivered per user. Undefined without them:
 * Lightning is unavailable.
 */
function readLightningSetup(): LightningSetup | undefined {
  const {
    LIGHTNING_EMBER_URL: urls,
    LIGHTNING_EMBER_NETWORK: networks,
    LIGHTNING_EMBER_CA_PEM: caPems,
    LIGHTNING_EMBER_APP_CERT_PEM: appCertPems,
    LIGHTNING_EMBER_APP_KEY_PEM: appKeyPems,
  } = Config

  if (!urls || !networks || !caPems || !appCertPems || !appKeyPems) return undefined

  // `env.ts` checked that the lists line up.
  const endpoints = networks.flatMap((network, index) => {
    const url = urls[index]
    const caPem = caPems[index]
    const appCertPem = appCertPems[index]
    const appKeyPem = appKeyPems[index]

    return url && caPem && appCertPem && appKeyPem
      ? [[CHAIN_IDS[network], { url, caPem, appCertPem, appKeyPem }] as const]
      : []
  })

  return { endpoints: Object.fromEntries(endpoints) }
}

export const lightningSetup = readLightningSetup()
