// Runs the generated Lightning API against the host build of the library.
// The ember tests need ember's regtest e2e deployment (`task e2e:up` in the
// ember repo) and run only with LIGHTNING_E2E=1; they read its `.state/env`
// from EMBER_E2E_DIR (the ember repo's `tests/e2e`).

import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  EmberError,
  Mnemonic,
  NodePhase,
  emberAuthNodeId,
  emberConnect,
  emberRecover,
  emberRegister,
  type EmberEndpoint,
} from './generated'

const NODE_MNEMONIC = `${'abandon '.repeat(23)}art`

const e2eEndpoint = (): EmberEndpoint => {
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
    url: value('EMBER_E2E_ADDR'),
    caPem: tls('ca.pem'),
    appCertPem: tls('app-cert.pem'),
    appKeyPem: tls('app-key.pem'),
  }
}

describe('lightning', () => {
  test('derives the ember auth id from the full 64-byte seed', () => {
    expect(Buffer.from(emberAuthNodeId(NODE_MNEMONIC)).toString('hex')).toBe(
      '02fd7690348393bfa30d6c9e838e48a51e1b3825a284a5f7b94de085248f70ba38',
    )
  })

  test('reports an invalid node mnemonic as EmberError.InvalidMnemonic', () => {
    let caught: unknown
    try {
      emberAuthNodeId('abandon abandon')
    } catch (error) {
      caught = error
    }
    expect(EmberError.InvalidMnemonic.instanceOf(caught)).toBe(true)
  })

  test.skipIf(process.env.LIGHTNING_E2E !== '1')(
    'registers, recovers the same node, lists it and reaches RUNNING on liquid-regtest',
    async () => {
      const endpoint = e2eEndpoint()
      const nodeMnemonic = Mnemonic.fromEntropy(
        crypto.getRandomValues(new Uint8Array(32)),
      ).toString()

      let missing: unknown
      try {
        await emberRecover(endpoint, nodeMnemonic)
      } catch (error) {
        missing = error
      }
      expect(EmberError.NotFound.instanceOf(missing)).toBe(true)

      const registered = await emberRegister(endpoint, nodeMnemonic, '')
      expect(registered.device.notAfterUnix).toBeGreaterThan(BigInt(Math.floor(Date.now() / 1000)))

      const recovered = await emberRecover(endpoint, nodeMnemonic)
      expect(recovered.nodeId).toBe(registered.nodeId)

      const node = await emberConnect(endpoint.url, recovered.device)

      const summary = await node.nodeSummary()
      expect(summary?.nodeId).toBe(registered.nodeId)

      let phase = await node.nodePhase()
      // A real k8s pod starts behind this call; nothing signals readiness but
      // the phase itself, so poll it on the wall clock.
      for (let attempt = 0; phase !== NodePhase.Running && attempt < 60; attempt++) {
        await Bun.sleep(5_000)
        phase = await node.nodePhase()
      }
      expect(phase).toBe(NodePhase.Running)

      const info = await node.getInfo()
      expect(info.network).toBe('liquid-regtest')
    },
    360_000,
  )
})
