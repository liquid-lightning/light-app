import type { PortfolioSnapshot } from '@repo/wallet-core'
import type { UseQueryResult } from '@tanstack/react-query'
import { Alert, Spinner } from 'heroui-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

type Props = {
  portfolio: UseQueryResult<PortfolioSnapshot>
  /** Shown once the portfolio has neither a sync running nor a failure. */
  emptyText: string
  /** Stands in for the content while syncing, when its layout is known; a spinner otherwise. */
  skeleton?: ReactNode
}

/** What stands in for portfolio data before the first sync has produced any. */
export function PortfolioPlaceholder({ portfolio, emptyText, skeleton }: Props) {
  const { t } = useTranslation()
  const snapshot = portfolio.data

  if (portfolio.isPending || snapshot?.isSyncing) {
    if (skeleton !== undefined) return skeleton

    return (
      <View className='flex-row items-center justify-center gap-2 py-4'>
        <Spinner size='sm' />
        <UiText variant='body-medium' className='text-muted'>
          {t('Syncing…')}
        </UiText>
      </View>
    )
  }

  // The portfolio query polls faster while a sync failed, so retrying is automatic.
  if (portfolio.isError || snapshot?.error) {
    return (
      <Alert status='warning'>
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>{t("Couldn't sync. Retrying…")}</Alert.Title>
        </Alert.Content>
      </Alert>
    )
  }

  return (
    <UiText variant='body-medium' className='text-muted py-4 text-center'>
      {emptyText}
    </UiText>
  )
}
