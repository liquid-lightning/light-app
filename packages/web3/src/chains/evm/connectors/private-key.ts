import { createWalletClient, http, type Chain, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'

import { createStore } from '../../../store'
import { NetworkNotConfiguredError, WalletNotConnectedError } from '../../../wallet/errors'
import type { ConnectedAccount, ConnectorSnapshot, WalletConnector } from '../../../wallet/types'
import type { EvmSigner } from '../types'

/**
 * Signs with a local key instead of a wallet app: local nodes (anvil, hardhat)
 * and end-to-end tests where no modal can be clicked. Never ship a real key.
 */
export function createPrivateKeyEvmConnector({
  privateKey,
  chains,
  id = 'private-key',
}: {
  privateKey: Hex
  /** Networks the account can use; the first one is active after connecting. */
  chains: readonly [Chain, ...Chain[]]
  id?: string
}): WalletConnector<EvmSigner> {
  const account = privateKeyToAccount(privateKey)
  const store = createStore<ConnectorSnapshot>({
    status: 'disconnected',
    address: undefined,
    chainId: undefined,
  })
  let chain = chains[0]

  const requireConnected = (): ConnectedAccount => {
    const snapshot = store.getSnapshot()
    if (snapshot.status !== 'connected') {
      throw new WalletNotConnectedError('eip155')
    }
    return snapshot
  }

  const setConnected = () => {
    const connected: ConnectedAccount = {
      status: 'connected',
      address: account.address,
      chainId: chain.id,
    }
    store.set(connected)
    return connected
  }

  return {
    id,
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    connect: async () => setConnected(),
    disconnect: async () => {
      store.set({
        status: 'disconnected',
        address: undefined,
        chainId: undefined,
      })
    },
    switchNetwork: async chainId => {
      requireConnected()
      const next = chains.find(candidate => candidate.id === chainId)
      if (!next) throw new NetworkNotConfiguredError(chainId)
      chain = next
      setConnected()
    },
    getSigner: async () => {
      requireConnected()
      return createWalletClient({ account, chain, transport: http() })
    },
  }
}
