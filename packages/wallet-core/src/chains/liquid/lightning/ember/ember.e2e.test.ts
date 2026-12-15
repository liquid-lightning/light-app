// Against ember's regtest e2e deployment (`task e2e:up` in the ember repo), through the host
// bindings; runs only with LIGHTNING_E2E=1 and reads `.state/env` from EMBER_E2E_DIR (the ember
// repo's `tests/e2e`).

import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { generateMnemonic } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'

import { loadLiquidNativeHost } from '../../../../testing/liquidNativeHost'
import { createEmberNodeProvider } from './createEmberNodeProvider'
import { createEmberRegistrar } from './createEmberRegistrar'
import { createEmberEndpoint, type EmberEndpointData } from './emberTypes'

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
      const native = await loadLiquidNativeHost()
      const endpoint = createEmberEndpoint(e2eEndpointData())
      const accountMnemonic = generateMnemonic(wordlist)
      const account = async <T>(run: (mnemonic: string) => Promise<T>) => run(accountMnemonic)
      const registrar = createEmberRegistrar({
        deriveNodeMnemonic: (mnemonic, { index, words }) =>
          new native.Signer(new native.Mnemonic(mnemonic), native.Network.regtestDefault())
            .deriveBip85Mnemonic(index, words)
            .toString(),
        native,
      })
      const provider = createEmberNodeProvider({ native })

      const attached = await registrar.attach({ account, endpoint })

      expect(attached.created).toBe(true)

      const node = await provider.connect({ account, credentials: attached.credentials, endpoint })

      try {
        const deadline = Date.now() + 240_000

        while ((await node.phase()) !== 'running') {
          if (Date.now() > deadline) throw new Error('The node never reached running')

          // A real pod starting on a real cluster: plan §7.1 polls every 1.5 s.
          await Bun.sleep(1500)
        }

        expect((await node.info()).network).toBe('liquid-regtest')
        expect(await provider.summary({ credentials: attached.credentials, endpoint })).toEqual({
          phase: 'running',
        })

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
