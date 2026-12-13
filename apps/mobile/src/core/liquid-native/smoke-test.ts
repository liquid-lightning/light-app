import {
  DerivationPath,
  Mnemonic,
  Network,
  Signer,
  SmplxProgram,
  WaterfallsClientBuilder,
  Wollet,
} from '@repo/liquid-native'

import { logger } from '@/core/logging'

const log = logger.child({ module: 'liquid-native-smoke-test' })

/** The BIP39 test mnemonic; its testnet wallet is public and funded by faucets. */
const ABANDON =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
/** First receive address of the abandon wallet on Liquid testnet: a known vector. */
const ABANDON_FIRST_ADDRESS =
  'tlq1qq2xvpcvfup5j8zscjq05u2wxxjcyewk7979f3mmz5l7uw5pqmx6xf5xy50hsn6vhkm5euwt72x878eq6zxx2z58hd7zrsg9qn'
const TESTNET_WATERFALLS = 'https://waterfalls.liquidwebwallet.org/liquidtestnet/api'
const TICK_MS = 16

export type LiquidNativeSmokeTestResult = {
  ok: boolean
  detail: string
}

/**
 * Exercises the native LWK and Simplex library end to end: key derivation
 * against a known address, an off-thread message signature, a Simplicity
 * compilation, and a full testnet scan.
 *
 * The scan also measures whether the JS thread kept running: a timer counts
 * its ticks while the scan is in flight, so a scan executed on the JS thread
 * shows up as missing ticks rather than as a merely slow result.
 */
export async function runLiquidNativeSmokeTest(): Promise<LiquidNativeSmokeTestResult> {
  try {
    log.info('Deriving the abandon wallet')
    const network = Network.testnet()
    const signer = new Signer(new Mnemonic(ABANDON), network)
    const wollet = new Wollet(network, signer.wpkhSlip77Descriptor())

    const address = wollet.address(0).address().toString()
    if (address !== ABANDON_FIRST_ADDRESS) {
      return { ok: false, detail: `Address mismatch: got ${address.slice(0, 16)}...` }
    }

    log.info('Signing a message')
    const signature = await signer.signMessage('lightspear', new DerivationPath("m/84'/1'/0'/0/0"))
    if (signature.length === 0) {
      return { ok: false, detail: 'Message signature is empty.' }
    }

    log.info('Compiling a Simplicity program')
    const cmr = await new SmplxProgram('fn main() { }', undefined, undefined, undefined).cmr()

    log.info('Scanning the abandon wallet on testnet')

    const client = new WaterfallsClientBuilder(network, TESTNET_WATERFALLS).build()
    let ticks = 0
    const timer = setInterval(() => {
      ticks += 1
    }, TICK_MS)
    const startedAt = Date.now()
    const update = await client.fullScan(wollet).finally(() => clearInterval(timer))
    const scanMs = Date.now() - startedAt
    log.info('Scan finished', { scanMs, ticks })

    if (update) wollet.applyUpdate(update)

    const expectedTicks = Math.floor(scanMs / TICK_MS)

    return {
      ok: true,
      detail: `Address and signature OK, CMR ${cmr.slice(0, 8)}…, scan ${scanMs}ms to tip ${wollet.tip().height()} with ${wollet.transactions().length} txs; JS thread ticked ${ticks}/${expectedTicks}.`,
    }
  } catch (error) {
    log.error('Liquid native smoke test failed', error)

    return {
      ok: false,
      detail: error instanceof Error ? error.message : 'Unknown native library failure.',
    }
  }
}
