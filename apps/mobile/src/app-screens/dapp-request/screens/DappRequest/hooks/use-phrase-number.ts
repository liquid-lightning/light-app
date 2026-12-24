import type { AccountGroupId } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'

import { walletQueries } from '@/api/modules/wallet'
import { listWallets } from '@/common/wallets'

/**
 * The number of the recovery phrase an account comes from, as the app calls it ("Phrase 1");
 * undefined when the device has only one, which needs no telling apart.
 */
export function usePhraseNumber() {
  const accounts = useQuery(walletQueries.accounts()).data
  const wallets = accounts ? listWallets(accounts) : []

  return (accountGroupId: AccountGroupId | undefined) => {
    if (wallets.length < 2) return undefined

    return wallets.find(({ accountGroups }) =>
      accountGroups.some(group => group.id === accountGroupId),
    )?.number
  }
}
