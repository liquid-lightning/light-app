import { test } from 'bun:test'
import assert from 'node:assert/strict'

import { delay } from 'es-toolkit'

import { WalletNotConnectedError } from '../wallet/errors'
import { createAppKitConnector } from './create-appkit-connector'
import { WalletModalClosedError } from './errors'
import type { AppKitClient } from './types'

function createFakeAppKit() {
  let account: { isConnected: boolean; address?: string; status: string } = {
    isConnected: false,
    status: 'disconnected',
  }
  let isOpen = false
  let openCalls = 0
  const accountListeners = new Set<() => void>()
  const stateListeners = new Set<(state: { open: boolean }) => void>()

  const setOpen = (open: boolean) => {
    isOpen = open
    for (const listener of stateListeners) listener({ open: isOpen })
  }

  const appKit = {
    ready: () => Promise.resolve(),
    getAccount: () => account,
    getCaipNetwork: () => undefined,
    getCaipNetworks: () => [],
    getProvider: () => undefined,
    getProviderType: () => undefined,
    subscribeAccount: (listener: () => void) => {
      accountListeners.add(listener)
      return () => accountListeners.delete(listener)
    },
    subscribeCaipNetworkChange: () => () => {},
    subscribeState: (listener: (state: { open: boolean }) => void) => {
      stateListeners.add(listener)
      return () => stateListeners.delete(listener)
    },
    open: async () => {
      openCalls++
      setOpen(true)
    },
    close: async () => setOpen(false),
    disconnect: async () => {},
    switchNetwork: async () => {},
  }

  return {
    // Structural fake of the AppKit surface the connector uses.
    appKit: appKit as unknown as AppKitClient,
    get openCalls() {
      return openCalls
    },
    get isOpen() {
      return isOpen
    },
    connectAccount(address: string) {
      account = { isConnected: true, address, status: 'connected' }
      for (const listener of accountListeners) listener()
    },
    setOpen,
  }
}

async function createReadyConnector() {
  const fake = createFakeAppKit()
  const connector = createAppKitConnector({
    appKit: fake.appKit,
    namespace: 'eip155',
    getSigner: () => 'signer',
  })
  await delay(0)
  return { fake, connector }
}

test('connect resolves when the wallet connects, even as the modal closes', async () => {
  const { fake, connector } = await createReadyConnector()

  const connection = connector.connect()
  await delay(0)
  fake.connectAccount('0xabc')
  fake.setOpen(false)

  const account = await connection
  assert.equal(account.address, '0xabc')
  assert.equal(connector.getSnapshot().status, 'connected')
  assert.equal(await connector.getSigner(), 'signer')
})

test('connect rejects when the modal closes without a connection', async () => {
  const { fake, connector } = await createReadyConnector()

  const connection = connector.connect()
  await delay(0)
  fake.setOpen(false)

  await assert.rejects(connection, WalletModalClosedError)
  await assert.rejects(connector.getSigner(), WalletNotConnectedError)
})

test('concurrent connect calls share one modal', async () => {
  const { fake, connector } = await createReadyConnector()

  const first = connector.connect()
  const second = connector.connect()
  await delay(0)
  fake.connectAccount('0xabc')

  assert.equal(await first, await second)
  assert.equal(fake.openCalls, 1)
})

test('aborting connect closes the modal and rejects with the reason', async () => {
  const { fake, connector } = await createReadyConnector()
  const controller = new AbortController()
  const reason = new Error('aborted by caller')

  const connection = connector.connect({ signal: controller.signal })
  await delay(0)
  controller.abort(reason)

  await assert.rejects(connection, error => error === reason)
  assert.equal(fake.isOpen, false)
})
