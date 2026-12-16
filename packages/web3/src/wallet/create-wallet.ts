import { createStore } from '../store'
import { UnknownConnectorError, WalletNotConnectedError } from './errors'
import type {
  ConnectedWallet,
  ConnectorSnapshot,
  Wallet,
  WalletConnector,
  WalletSnapshot,
} from './types'

/** Which connector represents the wallet, in order of precedence. */
const ACTIVE_STATUS_ORDER: readonly ConnectorSnapshot['status'][] = [
  'connected',
  'connecting',
  'reconnecting',
  'initializing',
]

/**
 * Combines the connectors configured for one chain into a single wallet. The
 * first connector is the default; the others are explicit alternatives.
 */
export function createWallet<TSigner>({
  namespace,
  connectors,
}: {
  /** CAIP-2 namespace, used in errors. */
  namespace: string
  connectors: readonly [WalletConnector<TSigner>, ...WalletConnector<TSigner>[]]
}): Wallet<TSigner> {
  const findActive = () => {
    for (const status of ACTIVE_STATUS_ORDER) {
      const connector = connectors.find(candidate => candidate.getSnapshot().status === status)
      if (connector) return connector
    }
    return undefined
  }

  const findConnected = () =>
    connectors.find(connector => connector.getSnapshot().status === 'connected')

  const readSnapshot = (): WalletSnapshot => {
    const active = findActive()
    if (!active) {
      return {
        status: 'disconnected',
        address: undefined,
        chainId: undefined,
        connectorId: undefined,
      }
    }
    return { ...active.getSnapshot(), connectorId: active.id }
  }

  const store = createStore(readSnapshot())
  for (const connector of connectors) {
    connector.subscribe(() => store.set(readSnapshot()))
  }

  const requireConnected = (): ConnectedWallet => {
    const snapshot = store.getSnapshot()
    if (snapshot.status !== 'connected') {
      throw new WalletNotConnectedError(namespace)
    }
    return snapshot
  }

  const requireConnectedConnector = () => {
    const connector = findConnected()
    if (!connector) throw new WalletNotConnectedError(namespace)
    return connector
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    connectors,
    connect: async (connectorId, options) => {
      const target =
        connectorId === undefined
          ? connectors[0]
          : connectors.find(connector => connector.id === connectorId)
      if (!target) throw new UnknownConnectorError(String(connectorId))

      const previous = findConnected()
      if (previous && previous !== target) await previous.disconnect()

      const account = await target.connect(options)
      return { ...account, connectorId: target.id }
    },
    disconnect: async () => {
      await findConnected()?.disconnect()
    },
    switchNetwork: async chainId => {
      await requireConnectedConnector().switchNetwork(chainId)
    },
    getSigner: async () => requireConnectedConnector().getSigner(),
    requireConnected,
  }
}
