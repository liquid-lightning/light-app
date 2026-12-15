import { useQuery } from '@tanstack/react-query'
import { Button, Spinner } from 'heroui-native'
import { createContext, Fragment, type PropsWithChildren, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { useAppPaddings } from '@/theme/utils'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

function useHomeQueries() {
  const accounts = useQuery(walletQueries.accounts())
  const chains = useQuery(walletQueries.chains())

  return { accounts, chains }
}

function toHomeValue({ accounts, chains }: ReturnType<typeof useHomeQueries>) {
  if (!accounts.data || !chains.data) return null

  const { accountGroups, selectedAccountGroupId } = accounts.data
  const accountGroup = accountGroups.find(group => group.id === selectedAccountGroupId)
  const chain = chains.data.chains.find(candidate => candidate.id === chains.data.selectedChainId)

  if (!accountGroup || !chain) return null

  return {
    accountGroup,
    accountGroups,
    chain,
    chains: chains.data.chains,
    /** The selected account and network: the scope of every portfolio query. */
    scope: { accountGroupId: accountGroup.id, chainId: chain.id },
  }
}

type HomeValue = NonNullable<ReturnType<typeof toHomeValue>>

const HomeContext = createContext<HomeValue | null>(null)

/** The selected account and network, with the lists they are picked from. */
export function useHome() {
  const value = useContext(HomeContext)

  if (!value) throw new Error('Home screens must be rendered inside HomeProvider')

  return value
}

/** Loads the accounts and networks every Home screen reads, and owns their failure. */
export function HomeProvider({ children }: PropsWithChildren) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const queries = useHomeQueries()
  const value = toHomeValue(queries)

  // Screens opened for one account keep nothing of it once another is
  // selected (a switch, or the removal of the selected one): they remount.
  if (value) {
    return (
      <HomeContext value={value}>
        <Fragment key={value.accountGroup.id}>{children}</Fragment>
      </HomeContext>
    )
  }

  const isPending = queries.accounts.isPending || queries.chains.isPending

  if (isPending) {
    return (
      <View className='bg-background flex-1 items-center justify-center'>
        <Spinner size='lg' accessibilityLabel={t('Loading the wallet')} />
      </View>
    )
  }

  const retry = () => {
    void queries.accounts.refetch()
    void queries.chains.refetch()
  }

  return (
    <View
      className='bg-background flex-1'
      style={{ paddingTop: appPaddings.top, paddingHorizontal: appPaddings.left }}
    >
      <UiEmpty>
        <UiEmptyHeader>
          <UiEmptyTitle>{t("Couldn't load the wallet")}</UiEmptyTitle>
          <UiEmptyDescription>
            {t('Something went wrong while reading the wallet. Try again.')}
          </UiEmptyDescription>
        </UiEmptyHeader>
        <Button onPress={retry}>{t('Try again')}</Button>
      </UiEmpty>
    </View>
  )
}
