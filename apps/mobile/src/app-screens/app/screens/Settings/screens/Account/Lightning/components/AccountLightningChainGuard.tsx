import type { AccountGroupId } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { createContext, type PropsWithChildren, useContext } from 'react'
import { useTranslation } from 'react-i18next'

import { type ScopedChain, walletQueries } from '@/api/modules/wallet'
import { LightningRouteFallback } from '@/app-screens/app/components/LightningRouteGuard'
import UiEmptyError from '@/ui/UiEmpty/error'

const AccountLightningChainContext = createContext<ScopedChain | null>(null)

/** The network an account's Lightning page works on, with the account; both already trusted. */
export function useAccountLightningChain() {
  const lightningChain = useContext(AccountLightningChainContext)

  if (!lightningChain) {
    throw new Error("An account's Lightning page renders inside its network guard")
  }

  return lightningChain
}

/**
 * The guard of an account's Lightning on one network: the branch works for
 * the account its URL names (`accountGroupId`, one of this wallet's; otherwise
 * back to Settings) on the network it names (`chainId`, one of the wallet's;
 * otherwise back to the account's Lightning, which picks one). Whether the
 * network offers Lightning is the page's to show.
 */
export function AccountLightningChainGuard({ children }: PropsWithChildren) {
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

  return <WalletChainGuard accountGroupId={account.id}>{children}</WalletChainGuard>
}

function WalletChainGuard({
  accountGroupId,
  children,
}: PropsWithChildren<{ accountGroupId: AccountGroupId }>) {
  const { t } = useTranslation()
  const { chainId } = useLocalSearchParams<{ chainId?: string | string[] }>()
  const chains = useQuery(walletQueries.chains())
  // The id comes from the URL: only a network of this wallet is trusted.
  const chain = chains.data?.chains.find(candidate => candidate.id === chainId)

  if (!chains.data && chains.isPending) return <LightningRouteFallback />

  if (!chains.data) {
    return (
      <LightningRouteFallback>
        <UiEmptyError
          title={t("Couldn't load networks")}
          onRetry={() => void chains.refetch()}
          isRetrying={chains.isFetching}
        />
      </LightningRouteFallback>
    )
  }

  if (!chain) {
    return (
      <Redirect
        href={{
          pathname: '/settings/account/[accountGroupId]/lightning',
          params: { accountGroupId },
        }}
      />
    )
  }

  // The branch's navigator draws its own headers.
  return (
    <AccountLightningChainContext value={{ chain, scope: { accountGroupId, chainId: chain.id } }}>
      <Stack.Screen options={{ headerShown: false }} />
      {children}
    </AccountLightningChainContext>
  )
}
