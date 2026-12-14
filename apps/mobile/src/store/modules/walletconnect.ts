import { useSyncExternalStore } from 'react'

import {
  getWalletConnectSnapshot,
  pairWalletConnect,
  startWalletConnect,
  subscribeWalletConnect,
} from '@/core/walletconnect'

/** Where the WalletConnect process stands: unconfigured, starting, ready or failed. */
const useStatus = () =>
  useSyncExternalStore(subscribeWalletConnect, () => getWalletConnectSnapshot().status)

/** The latest pairing, whether it started from a deep link, a scan or a paste. */
const usePairing = () =>
  useSyncExternalStore(subscribeWalletConnect, () => getWalletConnectSnapshot().pairing)

export const walletConnectStore = {
  useStatus,
  usePairing,
  start: startWalletConnect,
  pair: pairWalletConnect,
}
