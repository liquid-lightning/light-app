import type { AccountHoldings } from '@repo/wallet-core'
import type { UseQueryResult } from '@tanstack/react-query'
import { Alert, Spinner } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

type Props = {
  holdings: UseQueryResult<AccountHoldings>
  /** Shown once the holdings have neither a read running nor a failure. */
  emptyText: string
}

/** What stands in for the account's assets to send before any source has read them. */
export function HoldingsPlaceholder({ holdings, emptyText }: Props) {
  const { t } = useTranslation()
  const { data } = holdings
  const states = (data?.chains ?? []).flatMap(chain => Object.values(chain.sources))
  const hasNoRead = data?.assets === null

  if (holdings.isPending || (hasNoRead && states.some(state => state?.state === 'loading'))) {
    return (
      <View className='flex-row items-center justify-center gap-2 py-4'>
        <Spinner size='sm' />
        <UiText variant='body-medium' className='text-muted'>
          {t('Syncing…')}
        </UiText>
      </View>
    )
  }

  // Every source failed; the holdings poll faster then, so retrying is automatic.
  if (holdings.isError || hasNoRead) {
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
