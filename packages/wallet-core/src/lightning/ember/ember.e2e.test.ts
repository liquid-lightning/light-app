// Against ember's regtest e2e deployment (`task e2e:up` in the ember repo), through the host
// bindings; runs only with LIGHTNING_E2E=1 and reads `.state/env` from EMBER_E2E_DIR (the ember
// repo's `tests/e2e`).

import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { generateMnemonic } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'

import type { ChainRecord } from '../../chains/ChainRecord'
import {
  bunCryptoPort,
  createMemoryKeyValueStore,
  createMemorySecureKeyStore,
} from '../../testing/memoryPorts'
import { loadWalletNativeHost } from '../../testing/walletNativeHost'
import { createSecureVault } from '../../vault/createSecureVault'
import type { LightningScope } from '../contract'
import { createEmberClient } from './createEmberClient'
import type { EmberEndpointData } from './emberTypes'

const CHAIN: ChainRecord = {
  chainGroupId: 'liquid',
  id: 'liquid:regtest',
  name: 'Regtest',
  settings: {},
}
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
      const accountMnemonic = generateMnemonic(wordlist)
      const clock = { now: () => Date.now() }
      const vault = createSecureVault({
        clock,
        crypto: bunCryptoPort,
        kv: createMemoryKeyValueStore(),
        secureKeys: createMemorySecureKeyStore(),
      })

      await vault.create()

      const client = createEmberClient({
        accountSecret: () => async run => run(accountMnemonic),
        clock,
        deriveNodeMnemonic: (mnemonic, { index, words }) =>
          new native.Signer(new native.Mnemonic(mnemonic), native.Network.regtestDefault())
            .deriveBip85Mnemonic(index, words)
            .toString(),
        endpoints: { [CHAIN.id]: e2eEndpointData() },
        native,
        storage: vault.storage,
      })

      expect((await client.attach(SCOPE, CHAIN)).created).toBe(true)

      const node = await client.connect(SCOPE, CHAIN)

      try {
        const deadline = Date.now() + 240_000

        while ((await node.phase()) !== 'running') {
          if (Date.now() > deadline) throw new Error('The node never reached running')

          // A real pod starting on a real cluster: plan §7.1 polls every 1.5 s.
          await Bun.sleep(1500)
        }

        expect((await node.info()).network).toBe('liquid-regtest')
        expect(await client.summary(SCOPE, CHAIN)).toEqual({ phase: 'running' })

        const invoice = await node.createInvoice({
          amount: '25000000',
          description: 'e2e',
          label: `e2e-${Date.now()}`,
          providerAssetId: 'lbtc',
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
