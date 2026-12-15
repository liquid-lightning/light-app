import { describe, expect, test } from 'bun:test'

import type { ChainRecord } from '../../chains/ChainRecord'
import {
  bunCryptoPort,
  createManualClock,
  createMemoryKeyValueStore,
  createMemorySecureKeyStore,
} from '../../testing/memoryPorts'
import { rejectionOf } from '../../testing/rejection'
import { createSecureVault } from '../../vault/createSecureVault'
import type { SecureVault } from '../../vault/types'
import type { LightningScope, NodeDerivation } from '../contract'
import { isLightningError, LightningError } from '../errors'
import { createEmberClient } from './createEmberClient'
import { EMBER_DEVICES_STORAGE_KEY } from './emberDevices'
import type { EmberEndpointData, EmberNative } from './emberTypes'
import {
  createStubEmberNative,
  emberError,
  STUB_ENDPOINT_DATA,
  StubNodePhase,
  stubDevice,
  stubPem,
} from './testing/createStubEmberNative'

const ACCOUNT_MNEMONIC = 'account words'
const deriveNodeMnemonic = (accountMnemonic: string, { index, words }: NodeDerivation) =>
  `node(${accountMnemonic}, ${index}, ${words})`
const NODE_MNEMONIC = 'node(account words, 0, 24)'
const CHAIN: ChainRecord = {
  chainGroupId: 'liquid',
  id: 'liquid:regtest',
  name: 'Regtest',
  settings: {},
}
const SCOPE: LightningScope = { accountGroupId: 'account-group:1', chainId: CHAIN.id }
const DAY_SECONDS = 24n * 60n * 60n

type TestVault = { kv: { entries: Map<string, string> }; vault: SecureVault }

async function createVault(): Promise<TestVault> {
  const kv = createMemoryKeyValueStore()
  const vault = createSecureVault({
    clock: createManualClock(),
    crypto: bunCryptoPort,
    kv,
    secureKeys: createMemorySecureKeyStore(),
  })

  await vault.create()

  return { kv, vault }
}

async function setup(
  { native }: { native: EmberNative },
  {
    endpoint = STUB_ENDPOINT_DATA,
    vault,
  }: { endpoint?: EmberEndpointData; vault?: TestVault } = {},
) {
  const { kv, vault: stored } = vault ?? (await createVault())
  const client = createEmberClient({
    accountSecret: () => async run => run(ACCOUNT_MNEMONIC),
    clock: createManualClock(),
    deriveNodeMnemonic,
    endpoints: { [CHAIN.id]: endpoint },
    native,
    storage: stored.storage,
  })

  return { client, kv, vault: stored }
}

describe('createEmberClient', () => {
  test('attaches by Recover without registering when ember knows the node', async () => {
    const calls: string[] = []
    const stub = createStubEmberNative({
      async recover(ember, nodeMnemonic) {
        calls.push(`recover ${ember.url} ${nodeMnemonic}`)

        return { device: stubDevice('recovered'), nodeId: 'node-1' }
      },
    })
    const { client } = await setup(stub)

    expect(await client.attach(SCOPE, CHAIN)).toEqual({ created: false, providerNodeId: 'node-1' })
    expect(calls).toEqual([`recover ${STUB_ENDPOINT_DATA.url} ${NODE_MNEMONIC}`])
  })

  test('registers on the deployment network only after Recover finds no node', async () => {
    const calls: string[] = []
    const stub = createStubEmberNative({
      async recover() {
        calls.push('recover')
        throw emberError('NotFound')
      },
      async register(_ember, nodeMnemonic, network) {
        calls.push(`register ${nodeMnemonic} "${network}"`)

        return { device: stubDevice('registered'), nodeId: 'node-new' }
      },
    })
    const { client } = await setup(stub)

    expect(await client.attach(SCOPE, CHAIN)).toEqual({
      created: true,
      providerNodeId: 'node-new',
    })
    expect(calls).toEqual(['recover', `register ${NODE_MNEMONIC} ""`])
  })

  test('never registers when Recover fails otherwise, and keeps the native error as cause', async () => {
    const unavailable = emberError('ResourceExhausted')
    let registered = false
    const stub = createStubEmberNative({
      async recover() {
        throw unavailable
      },
      async register() {
        registered = true

        return { device: stubDevice('x'), nodeId: 'x' }
      },
    })
    const { client } = await setup(stub)

    const error = await rejectionOf(client.attach(SCOPE, CHAIN))

    expect(registered).toBe(false)
    expect(isLightningError(error, 'service-full')).toBe(true)
    expect((error as LightningError).cause).toBe(unavailable)
  })

  test('retries an expired challenge once, and rejects a second one as invalid-request', async () => {
    let attempts = 0
    const stub = createStubEmberNative({
      async recover() {
        attempts += 1

        if (attempts !== 2) throw emberError('InvalidArgument', 'challenge expired')

        return { device: stubDevice('second'), nodeId: 'node-1' }
      },
    })
    const { client } = await setup(stub)

    expect((await client.attach(SCOPE, CHAIN)).providerNodeId).toBe('node-1')
    expect(attempts).toBe(2)

    const error = await rejectionOf(client.attach(SCOPE, CHAIN))

    expect(isLightningError(error, 'invalid-request')).toBe(true)
  })

  test('an unreadable app certificate is the deployment’s fault, not the device’s', async () => {
    const stub = createStubEmberNative({
      async recover() {
        throw emberError('InvalidCertificate')
      },
    })
    const { client } = await setup(stub)

    expect(isLightningError(await rejectionOf(client.attach(SCOPE, CHAIN)), 'provider')).toBe(true)
  })

  test('re-creates: Recover, delete the node, then Register with the same key, keeping the new device', async () => {
    const calls: string[] = []
    const stub = createStubEmberNative({
      connect: (url, device) => calls.push(`connect ${url} ${device.certPem}`),
      node: {
        async deleteNode() {
          calls.push('delete')
        },
        nodePhase: async () => StubNodePhase.Running,
      },
      async recover(_ember, nodeMnemonic) {
        calls.push(`recover ${nodeMnemonic}`)

        return { device: stubDevice('old'), nodeId: 'node-old' }
      },
      async register(_ember, nodeMnemonic, network) {
        calls.push(`register ${nodeMnemonic} "${network}"`)

        return { device: stubDevice('new'), nodeId: 'node-new' }
      },
    })
    const { client } = await setup(stub)

    expect(await client.recreate(SCOPE, CHAIN)).toEqual({ providerNodeId: 'node-new' })
    expect(calls).toEqual([
      `recover ${NODE_MNEMONIC}`,
      `connect ${STUB_ENDPOINT_DATA.url} CERT old`,
      'delete',
      `register ${NODE_MNEMONIC} ""`,
    ])
    expect(stub.state.destroyed).toBe(1)

    calls.length = 0
    await client.connect(SCOPE, CHAIN)
    expect(calls).toEqual([`connect ${STUB_ENDPOINT_DATA.url} CERT new`])
  })

  test('re-creating a node already deleted only registers it', async () => {
    const calls: string[] = []
    const stub = createStubEmberNative({
      connect: () => calls.push('connect'),
      async recover() {
        calls.push('recover')

        throw emberError('NotFound')
      },
      async register() {
        calls.push('register')

        return { device: stubDevice('new'), nodeId: 'node-new' }
      },
    })
    const { client } = await setup(stub)

    expect(await client.recreate(SCOPE, CHAIN)).toEqual({ providerNodeId: 'node-new' })
    expect(calls).toEqual(['recover', 'register'])
  })

  test('connects with the device it stored, encrypted at rest; never before an attach', async () => {
    const devices: unknown[] = []
    const stub = createStubEmberNative({
      connect: (_url, device) => devices.push(device),
      node: { nodePhase: async () => StubNodePhase.Running },
      recover: async () => ({ device: stubDevice('d', 1_900_000_123n), nodeId: 'node-1' }),
    })
    const { client, kv } = await setup(stub)

    expect(await rejectionOf(client.connect(SCOPE, CHAIN))).toMatchObject({ code: 'not-enabled' })

    await client.attach(SCOPE, CHAIN)

    expect([...kv.entries.values()].some(value => value.includes('CERT d'))).toBe(false)

    const node = await client.connect(SCOPE, CHAIN)

    expect(await node.phase()).toBe('running')
    expect(devices).toEqual([stubDevice('d', 1_900_000_123n)])
  })

  test('a device expiring within 30 days is renewed by Recover before it connects', async () => {
    const calls: string[] = []
    let serial = 0
    const stub = createStubEmberNative({
      connect: (_url, device) => calls.push(`connect ${device.certPem}`),
      recover: async () => {
        serial += 1
        calls.push('recover')

        return {
          device: stubDevice(
            `${serial}`,
            1_700_000_000n + (serial === 1 ? 10n : 365n) * DAY_SECONDS,
          ),
          nodeId: 'node-1',
        }
      },
    })
    const { client } = await setup(stub)

    await client.attach(SCOPE, CHAIN)
    calls.length = 0
    await client.connect(SCOPE, CHAIN)
    await client.connect(SCOPE, CHAIN)

    expect(calls).toEqual(['recover', 'connect CERT 2', 'connect CERT 2'])
  })

  test('another deployment (a new CA) renews the device before it connects; renewal never registers', async () => {
    const calls: string[] = []
    let found = true
    const stub = createStubEmberNative({
      connect: (_url, device) => calls.push(`connect ${device.certPem}`),
      recover: async () => {
        calls.push('recover')

        if (!found) throw emberError('NotFound')

        return { device: stubDevice(`${calls.length}`), nodeId: 'node-1' }
      },
    })
    const first = await setup(stub)

    await first.client.attach(SCOPE, CHAIN)
    calls.length = 0

    const { client } = await setup(stub, {
      endpoint: { ...STUB_ENDPOINT_DATA, caPem: stubPem('CERTIFICATE', 'ca two') },
      vault: first,
    })

    await client.connect(SCOPE, CHAIN)
    expect(calls).toEqual(['recover', 'connect CERT 1'])

    const third = await setup(stub, {
      endpoint: { ...STUB_ENDPOINT_DATA, caPem: stubPem('CERTIFICATE', 'ca three') },
      vault: first,
    })

    found = false
    expect(await rejectionOf(third.client.connect(SCOPE, CHAIN))).toMatchObject({
      code: 'not-found',
    })
  })

  test('rejected credentials are renewed once per call, then reported', async () => {
    const calls: string[] = []
    let rejections = 1
    const stub = createStubEmberNative({
      connect: (_url, device) => calls.push(`connect ${device.certPem}`),
      node: {
        nodePhase: async () => {
          calls.push('phase')

          if (rejections > 0) {
            rejections -= 1
            throw emberError('Unauthenticated')
          }

          return StubNodePhase.Running
        },
      },
      recover: async () => {
        calls.push('recover')

        return { device: stubDevice(`${calls.length}`), nodeId: 'node-1' }
      },
    })
    const { client } = await setup(stub)

    await client.attach(SCOPE, CHAIN)
    calls.length = 0

    const node = await client.connect(SCOPE, CHAIN)

    expect(await node.phase()).toBe('running')
    expect(calls).toEqual(['connect CERT 1', 'phase', 'recover', 'connect CERT 3', 'phase'])
    expect(stub.state.destroyed).toBe(1)

    rejections = 2
    expect(isLightningError(await rejectionOf(node.phase()), 'credentials')).toBe(true)

    node.close()
    expect(stub.state.destroyed).toBe(3)
  })

  test('a passive read renews rejected credentials once too', async () => {
    let rejected = false
    const recovered: string[] = []
    const stub = createStubEmberNative({
      node: {
        nodeSummary: async () => {
          if (!rejected) {
            rejected = true
            throw emberError('PermissionDenied')
          }

          return { createdAt: '', nodeId: 'node-1', phase: StubNodePhase.Stopped }
        },
      },
      recover: async () => {
        recovered.push('recover')

        return { device: stubDevice('d'), nodeId: 'node-1' }
      },
    })
    const { client } = await setup(stub)

    await client.attach(SCOPE, CHAIN)

    expect(await client.summary(SCOPE, CHAIN)).toEqual({ phase: 'stopped' })
    expect(recovered).toEqual(['recover', 'recover'])
  })

  test('forgetting the account drops its devices', async () => {
    const stub = createStubEmberNative({
      recover: async () => ({ device: stubDevice('d'), nodeId: 'node-1' }),
    })
    const { client, vault } = await setup(stub)

    await client.attach(SCOPE, CHAIN)
    await client.forgetAccount(SCOPE.accountGroupId)

    expect(await rejectionOf(client.connect(SCOPE, CHAIN))).toMatchObject({ code: 'not-enabled' })
    expect(JSON.parse((await vault.storage().getItem(EMBER_DEVICES_STORAGE_KEY))!)).toEqual({
      devices: [],
      version: 1,
    })
  })

  test('a malformed deployment, or none for the chain, is refused before calling ember', async () => {
    const stub = createStubEmberNative()
    const { client } = await setup(stub, { endpoint: { ...STUB_ENDPOINT_DATA, appKeyPem: '' } })

    expect(await rejectionOf(client.attach(SCOPE, CHAIN))).toMatchObject({
      code: 'invalid-request',
    })
    expect(await rejectionOf(client.attach(SCOPE, { ...CHAIN, id: 'liquid:other' }))).toMatchObject(
      { code: 'not-available' },
    )
  })
})
