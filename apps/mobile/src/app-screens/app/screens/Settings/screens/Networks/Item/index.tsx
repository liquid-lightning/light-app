import { useQuery } from '@tanstack/react-query'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { walletQueries } from '@/api/modules/wallet'
import { FamilyNetworkForm } from '@/common/chain-families'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

/** One network's settings, in its family's form: edit them, or remove a custom network. */
export default function NetworkItem() {
  const { t } = useTranslation()
  const { chainId } = useLocalSearchParams<'/settings/networks/[chainId]'>()
  const chains = useQuery(walletQueries.chains())

  const { data } = chains

  if (!data && chains.isPending) {
    // The network form: its fields, then its save.
    return (
      <UiPage scrollEnabled={false}>
        <UiSkeleton label={t('Loading networks')}>
          <UiSkeleton.Field />
          <UiSkeleton.Field />
          <UiSkeleton.Field />
          <UiSkeleton.Field />
          <UiSkeleton.Button />
        </UiSkeleton>
      </UiPage>
    )
  }

  if (!data) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't load networks")}
          onRetry={() => void chains.refetch()}
          isRetrying={chains.isFetching}
        />
      </UiPage>
    )
  }

  // The id comes from the URL, so it may name no network, or one just removed.
  const chain = data.chains.find(candidate => candidate.id === chainId)

  if (!chain) return <Redirect href='/settings/networks' />

  return (
    <>
      <Stack.Screen options={{ title: chain.name }} />
      {/* Keyed by id: a different network starts from its own record. */}
      <FamilyNetworkForm key={chain.id} chain={chain} />
    </>
  )
}
