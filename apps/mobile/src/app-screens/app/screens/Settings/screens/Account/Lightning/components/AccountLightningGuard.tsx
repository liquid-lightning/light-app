import type { AccountGroupId } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { type Href, Redirect, useLocalSearchParams } from 'expo-router'
import type { PropsWithChildren } from 'react'
import { useTranslation } from 'react-i18next'

import { walletQueries } from '@/api/modules/wallet'
import {
  LightningRouteFallback,
  LightningRouteGuard,
} from '@/app-screens/app/components/LightningRouteGuard'
import { useLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import UiEmptyError from '@/ui/UiEmpty/error'

/**
 * The guard of an account's Lightning tools in Settings: the branch works for
 * the account its URL names (`accountGroupId`, one of this wallet's) on the
 * network it names (`chainId`, one offering Lightning to that account), and
 * only while the account enabled Lightning there; otherwise back to the
 * account's Lightning page.
 */
export function AccountLightningGuard({ children }: PropsWithChildren) {
  const { t } = useTranslation()
  // The branch's layout has no route of its own to type the params by.
  const { accountGroupId } = useLocalSearchParams<{ accountGroupId?: string | string[] }>()
  const accounts = useQuery(walletQueries.accounts())
  // The id comes from the URL: only an account of this wallet is trusted.
  const account = accounts.data?.accountGroups.find(group => group.id === accountGroupId)

  if (!accounts.data && accounts.isPending) return <LightningRouteFallback />

  if (!accounts.data) {
    return (
      <LightningRouteFallback>
        <UiEmptyError
          title={t('Something went wrong while reading the wallet. Try again.')}
          onRetry={() => void accounts.refetch()}
          isRetrying={accounts.isFetching}
        />
      </LightningRouteFallback>
    )
  }

  if (!account) return <Redirect href='/settings' />

  return <AccountChainGuard accountGroupId={account.id}>{children}</AccountChainGuard>
}

function AccountChainGuard({
  accountGroupId,
  children,
}: PropsWithChildren<{ accountGroupId: AccountGroupId }>) {
  const { chainId } = useLocalSearchParams<{ chainId?: string | string[] }>()
  // The id comes from the URL: only a network offering Lightning to the account is trusted.
  const lightningChain = useLightningChains(accountGroupId).find(
    ({ scopedChain }) => scopedChain.chain.id === chainId,
  )
  const exitHref: Href = {
    pathname: '/settings/account/[accountGroupId]/lightning',
    params: { accountGroupId },
  }

  if (!lightningChain) return <Redirect href={exitHref} />

  // Whether the network offers Lightning, and whether it is on, is the shared gate's to read.
  return (
    <LightningRouteGuard lightningChain={lightningChain.scopedChain} exitHref={exitHref}>
      {children}
    </LightningRouteGuard>
  )
}
