import { useMutation } from '@tanstack/react-query'

import { walletMutations } from '@/api/modules/wallet'
import { walletSessionStore } from '@/store/modules/wallet-session'

/**
 * Opening the wallet session is the outcome of passing local auth: unlocking
 * the lockscreen, or setting up (or settling) a method after onboarding. A
 * local-auth success handler calls the returned function once the store holds
 * its result; it opens the session only when that success is the last step
 * before it. The root layout then shows the session gate, which follows the
 * open until the wallet is ready.
 */
export function useOpenWalletSession() {
  const isCreating = walletSessionStore.useHasPendingWallet()
  const { mutate } = useMutation(walletMutations.openSession(isCreating))

  return () => {
    if (walletSessionStore.isOpenDue()) mutate()
  }
}
