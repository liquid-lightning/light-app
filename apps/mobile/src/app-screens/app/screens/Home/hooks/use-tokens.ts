import { useQuery } from '@tanstack/react-query'

import { useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { tokensOf } from '@/app-screens/app/screens/Home/tokens'

/** The account's tokens on the networks shown, and the holdings read they come from. */
export function useTokens() {
  const selection = useWalletSelection()
  const { selected } = selection
  const holdings = useQuery(walletQueries.holdings(selection))
  const { data } = holdings

  return {
    /** None until a source read the account's holdings. */
    tokens: data ? tokensOf(data, selected) : [],
    holdings,
  }
}
