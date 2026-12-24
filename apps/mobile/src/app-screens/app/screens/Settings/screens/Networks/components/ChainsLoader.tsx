import type { ChainsState } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { walletQueries } from '@/api/modules/wallet'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

/** The page of a list of the wallet's networks: them once read, else its loading or failure. */
export function ChainsLoader({ children }: { children: (chains: ChainsState) => ReactNode }) {
  const { t } = useTranslation()
  const chains = useQuery(walletQueries.chains())
  const { data } = chains

  if (!data && chains.isPending) {
    return (
      <UiPage scrollEnabled={false}>
        <UiSkeleton label={t('Loading networks')}>
          <UiSkeleton.List rows={2} hasDescription hasSeparators />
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

  return <UiPage>{children(data)}</UiPage>
}
