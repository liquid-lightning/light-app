import type { ActiveConfirmation } from '@repo/wallet-core'

import { walletCore } from '@/core/wallet'

/**
 * Puts a dapp's confirmation on screen, or none. The wallet core shows one at a time and only a
 * connected dapp fills it, so a story answers in its place.
 */
export function showConfirmation(active: ActiveConfirmation | null) {
  walletCore.confirmations.getActive = () => active
}
