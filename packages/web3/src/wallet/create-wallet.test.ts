import { test } from 'bun:test'
import assert from 'node:assert/strict'

import { createStore } from '../store'
import { createWallet } from './create-wallet'
import { UnknownConnectorError, WalletNotConnectedError } from './errors'
import type { ConnectorSnapshot, WalletConnector } from './types'

const DISCONNECTED: ConnectorSnapshot = {
  status: 'disconnected',
  address: undefined,
  chainId: undefined,
}

function createFakeConnector(id: string, address: string) {
  const store = createStore<ConnectorSnapshot>(DISCONNECTED)
  const connector: WalletConnector<string> = {
    id,
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    connect: async () => {
      const account = { status: 'connected' as const, address, chainId: 1 }
      store.set(account)
      return account
    },
    disconnect: async () => store.set(DISCONNECTED),
    switchNetwork: async () => {},
    getSigner: async () => `${id}-signer`,
  }
  return connector
}

function createTestWallet() {
  const modal = createFakeConnector('modal', '0xmodal')
  const ledger = createFakeConnector('ledger', '0xledger')
  const wallet = createWallet({
    namespace: 'eip155',
    connectors: [modal, ledger],
  })
  return { wallet, modal, ledger }
}

test('connect uses the first connector by default', async () => {
  const { wallet } = createTestWallet()

  const connected = await wallet.connect()

  assert.equal(connected.connectorId, 'modal')
  assert.equal(wallet.getSnapshot().address, '0xmodal')
  assert.equal(await wallet.getSigner(), 'modal-signer')
})

test('connecting another connector disconnects the previous one', async () => {
  const { wallet, modal } = createTestWallet()
  await wallet.connect()

  await wallet.connect('ledger')

  assert.equal(modal.getSnapshot().status, 'disconnected')
  assert.equal(wallet.getSnapshot().connectorId, 'ledger')
  assert.equal(await wallet.getSigner(), 'ledger-signer')
})

test('connect rejects an unknown connector id', async () => {
  const { wallet } = createTestWallet()

  await assert.rejects(wallet.connect('missing'), UnknownConnectorError)
})

test('signer and network operations require a connected wallet', async () => {
  const { wallet } = createTestWallet()

  await assert.rejects(wallet.getSigner(), WalletNotConnectedError)
  await assert.rejects(wallet.switchNetwork(1), WalletNotConnectedError)
  assert.throws(() => wallet.requireConnected(), WalletNotConnectedError)
})
