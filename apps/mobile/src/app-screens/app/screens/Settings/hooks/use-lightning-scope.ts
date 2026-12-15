import type { AccountGroupId, LightningScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { walletQueries } from '@/api/modules/wallet'

/**
 * The Lightning scope of an account on the selected network: the selected
 * account unless `accountGroupId` names another (an account's settings).
 * Undefined until the accounts and networks are read.
 */
export function useLightningScope(accountGroupId?: AccountGroupId): LightningScope | undefined {
  const selectedAccountGroupId = useQuery({
    ...walletQueries.accounts(),
    select: state => state.selectedAccountGroupId,
  }).data
  const chainId = useQuery({
    ...walletQueries.chains(),
    select: state => state.selectedChainId,
  }).data
  const scopeAccountGroupId = accountGroupId ?? selectedAccountGroupId

  return useMemo(
    () =>
      scopeAccountGroupId === undefined || chainId === undefined
        ? undefined
        : { accountGroupId: scopeAccountGroupId, chainId },
    [scopeAccountGroupId, chainId],
  )
}
