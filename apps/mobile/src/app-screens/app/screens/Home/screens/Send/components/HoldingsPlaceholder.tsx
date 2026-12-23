import type { AccountHoldings } from '@repo/wallet-core'
import type { UseQueryResult } from '@tanstack/react-query'
import { SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { AssetTrigger } from '@/app-screens/app/screens/Home/components/AssetTrigger'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

type Props = { holdings: UseQueryResult<AccountHoldings> }

/** Send before there is an asset to send: still syncing, failed to, or nothing held. */
export function HoldingsPlaceholder({ holdings }: Props) {
  const { t } = useTranslation()
  const { data } = holdings
  const states = (data?.chains ?? []).flatMap(chain => Object.values(chain.sources))
  const hasNoRead = data?.assets === null

  // Shaped like the recipient step it becomes.
  if (holdings.isPending || (hasNoRead && states.some(state => state?.state === 'loading'))) {
    return (
      <UiPage className='gap-5'>
        <AssetTrigger holding={undefined} />
        <UiSkeleton label={t('Syncing…')} className='gap-3'>
          <UiSkeleton.Line className='w-28' />
          <SkeletonGroup.Item className='h-32 rounded-2xl' />
          <View className='flex-row gap-3'>
            <UiSkeleton.Button className='flex-1' />
            <UiSkeleton.Button className='flex-1' />
          </View>
        </UiSkeleton>
      </UiPage>
    )
  }

  return (
    <UiPage isCentered>
      {(() => {
        // Every source failed; the holdings poll faster then, so retrying is automatic.
        if (holdings.isError || hasNoRead) {
          return <UiEmptyError title={t("Couldn't sync. Retrying…")} />
        }

        return (
          <UiEmptyNoData
            title={t('No tokens to send yet')}
            description={t('Tokens you receive will show up here.')}
          />
        )
      })()}
    </UiPage>
  )
}
