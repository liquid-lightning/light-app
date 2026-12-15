import { useCallback } from 'react'

import { walletCore } from '@/core/wallet'

/** Approves the confirmation `id` with the page's result; the core ignores a stale id. */
export function useRespond(id: string): (result?: unknown) => void {
  return useCallback(
    (result?: unknown) => walletCore.confirmations.respond(id, { approved: true, result }),
    [id],
  )
}
