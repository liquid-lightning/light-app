import { describe, expect, test } from 'bun:test'

import type { NodeDerivation } from '../../../../lightning/contract'
import { isLightningError, LightningError } from '../../../../lightning/errors'
import { createEmberNodeProvider } from './createEmberNodeProvider'
import { createEmberRegistrar } from './createEmberRegistrar'
import { createEmberEndpoint } from './emberTypes'
import {
  createStubEmberNative,
  emberError,
  STUB_ENDPOINT_DATA,
  StubNodePhase,
  stubDevice,
} from './testing/createStubEmberNative'

const ACCOUNT_MNEMONIC = 'account words'
const endpoint = createEmberEndpoint(STUB_ENDPOINT_DATA)
const account = async <T>(run: (accountMnemonic: string) => Promise<T>) => run(ACCOUNT_MNEMONIC)
const deriveNodeMnemonic = (accountMnemonic: string, { index, words }: NodeDerivation) =>
  `node(${accountMnemonic}, ${index}, ${words})`
const NODE_MNEMONIC = 'node(account words, 0, 24)'

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }

  throw new Error('Expected a rejection')
}

describe('createEmberRegistrar', () => {
  test('attaches by Recover without registering when ember knows the node', async () => {
    const calls: string[] = []
    const { native } = createStubEmberNative({
      async recover(ember, nodeMnemonic) {
        calls.push(`recover ${ember.url} ${nodeMnemonic}`)

        return { device: stubDevice('recovered', 1_900_000_000n), nodeId: 'node-1' }
      },
    })

    const attached = await createEmberRegistrar({ deriveNodeMnemonic, native }).attach({
      account,
      endpoint,
    })

    expect(calls).toEqual([`recover ${STUB_ENDPOINT_DATA.url} ${NODE_MNEMONIC}`])
    expect(attached.created).toBe(false)
    expect(attached.providerNodeId).toBe('node-1')
    expect(attached.credentials.expiresAt).toBe(1_900_000_000_000)
  })

  test('registers on the deployment network only after Recover finds no node', async () => {
    const calls: string[] = []
    const { native } = createStubEmberNative({
      async recover() {
        calls.push('recover')
        throw emberError('NotFound')
      },
      async register(_ember, nodeMnemonic, network) {
        calls.push(`register ${nodeMnemonic} "${network}"`)

        return { device: stubDevice('registered'), nodeId: 'node-new' }
      },
    })

    const attached = await createEmberRegistrar({ deriveNodeMnemonic, native }).attach({
      account,
      endpoint,
    })

    expect(calls).toEqual(['recover', `register ${NODE_MNEMONIC} ""`])
    expect(attached).toMatchObject({ created: true, providerNodeId: 'node-new' })
  })

  test('never registers when Recover fails otherwise, and keeps the native error as cause', async () => {
    const unavailable = emberError('ResourceExhausted')
    let registered = false
    const { native } = createStubEmberNative({
      async recover() {
        throw unavailable
      },
      async register() {
        registered = true

        return { device: stubDevice('x'), nodeId: 'x' }
      },
    })

    const error = await rejection(
      createEmberRegistrar({ deriveNodeMnemonic, native }).attach({ account, endpoint }),
    )

    expect(registered).toBe(false)
    expect(isLightningError(error, 'service-full')).toBe(true)
    expect((error as LightningError).cause).toBe(unavailable)
  })

  test('retries an expired challenge once', async () => {
    let attempts = 0
    const { native } = createStubEmberNative({
      async recover() {
        attempts += 1

        if (attempts === 1) throw emberError('InvalidArgument', 'challenge expired')

        return { device: stubDevice('second'), nodeId: 'node-1' }
      },
    })

    const attached = await createEmberRegistrar({ deriveNodeMnemonic, native }).attach({
      account,
      endpoint,
    })

    expect(attempts).toBe(2)
    expect(attached.providerNodeId).toBe('node-1')
  })

  test('a second rejected challenge rejects as invalid-request', async () => {
    const { native } = createStubEmberNative({
      async recover() {
        throw emberError('InvalidArgument')
      },
    })

    const error = await rejection(
      createEmberRegistrar({ deriveNodeMnemonic, native }).attach({ account, endpoint }),
    )

    expect(isLightningError(error, 'invalid-request')).toBe(true)
  })

  test('renews by Recover and never registers a missing node', async () => {
    const { native } = createStubEmberNative({
      async recover() {
        throw emberError('NotFound')
      },
    })

    const error = await rejection(
      createEmberRegistrar({ deriveNodeMnemonic, native }).renew({ account, endpoint }),
    )

    expect(isLightningError(error, 'not-found')).toBe(true)
  })

  test('re-creates: Recover, delete the node, then Register with the same key', async () => {
    const calls: string[] = []
    const { native, state } = createStubEmberNative({
      connect: (url, device) => calls.push(`connect ${url} ${device.certPem}`),
      node: {
        async deleteNode() {
          calls.push('delete')
        },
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
    const registrar = createEmberRegistrar({ deriveNodeMnemonic, native })
    const { credentials } = await registrar.renew({ account, endpoint })

    calls.length = 0

    const recreated = await registrar.recreate({ account, credentials, endpoint })

    expect(calls).toEqual([
      `recover ${NODE_MNEMONIC}`,
      `connect ${STUB_ENDPOINT_DATA.url} CERT old`,
      'delete',
      `register ${NODE_MNEMONIC} ""`,
    ])
    expect(state.destroyed).toBe(1)
    expect(recreated.providerNodeId).toBe('node-new')
  })

  test('re-creating a node already deleted only registers it', async () => {
    const calls: string[] = []
    const { native } = createStubEmberNative({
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

    const recreated = await createEmberRegistrar({ deriveNodeMnemonic, native }).recreate({
      account,
      credentials: { data: null, expiresAt: null, provider: 'ember' },
      endpoint,
    })

    expect(calls).toEqual(['recover', 'register'])
    expect(recreated.providerNodeId).toBe('node-new')
  })

  test('an unreadable app certificate is the deployment’s fault, not the device credentials', async () => {
    const { native } = createStubEmberNative({
      async recover() {
        throw emberError('InvalidCertificate')
      },
    })

    const error = await rejection(
      createEmberRegistrar({ deriveNodeMnemonic, native }).attach({ account, endpoint }),
    )

    expect(isLightningError(error, 'provider')).toBe(true)
  })

  test('the credentials it issues connect with the same device identity', async () => {
    const devices: unknown[] = []
    const { native } = createStubEmberNative({
      connect: (_url, device) => devices.push(device),
      node: { nodePhase: async () => StubNodePhase.Running },
      recover: async () => ({ device: stubDevice('d', 1_900_000_123n), nodeId: 'node-1' }),
    })
    const { credentials } = await createEmberRegistrar({ deriveNodeMnemonic, native }).attach({
      account,
      endpoint,
    })
    // Stored as JSON in the vault.
    const stored = JSON.parse(JSON.stringify(credentials))

    const node = await createEmberNodeProvider({ native }).connect({
      account,
      credentials: stored,
      endpoint,
    })

    expect(await node.phase()).toBe('running')
    expect(devices).toEqual([stubDevice('d', 1_900_000_123n)])
  })

  test('rejects an endpoint of another provider before calling ember', async () => {
    const { native } = createStubEmberNative()

    const error = await rejection(
      createEmberRegistrar({ deriveNodeMnemonic, native }).attach({
        account,
        endpoint: { ...endpoint, provider: 'other' },
      }),
    )

    expect(isLightningError(error, 'invalid-request')).toBe(true)
  })
})
