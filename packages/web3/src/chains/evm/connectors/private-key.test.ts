import { test } from 'bun:test'
import assert from 'node:assert/strict'

import { foundry, sepolia } from 'viem/chains'

import { NetworkNotConfiguredError, WalletNotConnectedError } from '../../../wallet/errors'
import { createPrivateKeyEvmConnector } from './private-key'

// Well-known first anvil/hardhat dev account; holds no real funds.
const DEV_PRIVATE_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'
const DEV_ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'

test('connect exposes the key account on the first chain', async () => {
  const connector = createPrivateKeyEvmConnector({
    privateKey: DEV_PRIVATE_KEY,
    chains: [foundry, sepolia],
  })

  const account = await connector.connect()
  const signer = await connector.getSigner()

  assert.equal(account.address, DEV_ADDRESS)
  assert.equal(account.chainId, foundry.id)
  assert.equal(signer.account.address, DEV_ADDRESS)
  assert.equal(signer.chain.id, foundry.id)
})

test('switchNetwork moves the signer to a configured chain only', async () => {
  const connector = createPrivateKeyEvmConnector({
    privateKey: DEV_PRIVATE_KEY,
    chains: [foundry, sepolia],
  })
  await connector.connect()

  await connector.switchNetwork(sepolia.id)
  assert.equal((await connector.getSigner()).chain.id, sepolia.id)

  await assert.rejects(connector.switchNetwork(1), NetworkNotConfiguredError)
})

test('a disconnected connector has no signer', async () => {
  const connector = createPrivateKeyEvmConnector({
    privateKey: DEV_PRIVATE_KEY,
    chains: [foundry],
  })
  await connector.connect()
  await connector.disconnect()

  await assert.rejects(connector.getSigner(), WalletNotConnectedError)
})
