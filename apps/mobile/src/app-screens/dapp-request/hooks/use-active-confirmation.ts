import type { ActiveConfirmation } from '@repo/wallet-core'
import { useSyncExternalStore } from 'react'

import { walletCore } from '@/core/wallet'

const subscribe = (listener: () => void) => walletCore.confirmations.subscribe(listener)
const getActive = () => walletCore.confirmations.getActive()

/** The dapp confirmation on screen, or null; the core keeps one at a time. */
export function useActiveConfirmation(): ActiveConfirmation | null {
  return useSyncExternalStore(subscribe, getActive)
}
