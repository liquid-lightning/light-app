// Against ember's regtest e2e deployment (`task e2e:up` in the ember repo), through the host
// bindings; runs only with LIGHTNING_E2E=1 and reads `.state/env` from EMBER_E2E_DIR (the ember
// repo's `tests/e2e`).

import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { generateMnemonic } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'

import { deriveNodeMnemonic } from '../../../lightning/accountSecret'
import type { LightningScope } from '../../../lightning/contract'
import { createEmberClient } from '../../../lightning/providers/ember/createEmberClient'
import type { EmberEndpointData } from '../../../lightning/providers/ember/emberTypes'
import {
  bunCryptoPort,
  createMemoryKeyValueStore,
  createMemorySecureKeyStore,
} from '../../../testing/memoryPorts'
import { loadWalletNativeHost } from '../../../testing/walletNativeHost'
import { createSecureVault } from '../../../vault/createSecureVault'
import { liquidLightningAssetIds } from './liquidLightningAssets'
import { LIQUID_LIGHTNING_NETWORKS } from './liquidLightningNetworks'

const CHAIN = {
  family: 'liquid',
  id: 'liquid:regtest',
  name: 'Regtest',
  settings: { backend: { url: 'http://regtest.invalid' }, network: 'regtest' },
} as const
const SCOPE: LightningScope = { accountGroupId: 'account-group:1', chainId: CHAIN.id }

function e2eEndpointData(): EmberEndpointData {
  const dir = process.env.EMBER_E2E_DIR

  if (dir === undefined) throw new Error('EMBER_E2E_DIR is not set')

  const env = new Map(
    readFileSync(join(dir, '.state/env'), 'utf8')
      .split('\n')
      .flatMap(line => {
        const at = line.indexOf('=')

        return at < 0 ? [] : [[line.slice(0, at).trim(), line.slice(at + 1).trim()] as const]
      }),
  )
  const value = (key: string) => {
    const found = process.env[key] ?? env.get(key)

    if (found === undefined) throw new Error(`${key} missing from ${dir}/.state/env`)

    return found
  }
  const tls = (file: string) => readFileSync(join(value('EMBER_E2E_TLS_DIR'), file), 'utf8')

  return {
    appCertPem: tls('app-cert.pem'),
    appKeyPem: tls('app-key.pem'),
    caPem: tls('ca.pem'),
    url: value('EMBER_E2E_ADDR'),
  }
}

describe('ember e2e', () => {
  test.skipIf(process.env.LIGHTNING_E2E !== '1')(
    'enables a node, reaches running on liquid-regtest, creates an invoice and decodes it',
    async () => {
      const native = await loadWalletNativeHost()
      const walletMnemonic = generateMnemonic(wordlist)
      const clock = { now: () => Date.now() }
      const vault = createSecureVault({
        clock,
        crypto: bunCryptoPort,
        kv: createMemoryKeyValueStore(),
        secureKeys: createMemorySecureKeyStore(),
      })

      await vault.create()

      const client = createEmberClient({
        accountSecret: () => async run => run({ accountIndex: 0, walletMnemonic }),
        clock,
        deriveNodeMnemonic: (mnemonic, derivation) =>
          deriveNodeMnemonic(native, mnemonic, derivation),
        endpoints: { [CHAIN.id]: e2eEndpointData() },
        native,
        storage: vault.storage,
      })

      expect((await client.attach(SCOPE)).created).toBe(true)

      const { providerNative } = liquidLightningAssetIds(native, CHAIN)
      const node = await client.connect(SCOPE, providerNative)

      try {
        const deadline = Date.now() + 240_000

        while ((await node.phase()) !== 'running') {
          if (Date.now() > deadline) throw new Error('The node never reached running')

          // A real pod starting on a real cluster: plan §7.1 polls every 1.5 s.
          await Bun.sleep(1500)
        }

        expect((await node.info()).network).toBe(LIQUID_LIGHTNING_NETWORKS.regtest.expectedNetwork)
        expect(await client.summary(SCOPE)).toEqual({ phase: 'running' })

        const invoice = await node.createInvoice({
          amount: '25000000',
          description: 'e2e',
          label: `e2e-${Date.now()}`,
          providerAssetId: providerNative.id,
        })
        const decoded = await node.decode(invoice.bolt11)

        expect(decoded).toMatchObject({
          amount: '25000000',
          description: 'e2e',
          paymentHash: invoice.paymentHash,
        })
      } finally {
        node.close()
      }
    },
    360_000,
  )
})
