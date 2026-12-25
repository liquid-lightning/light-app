import type { LightningNodeHistoryEntry } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { ListGroup, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { useActivityDates } from '@/common/use-activity-dates'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { AdvancedScreen } from '../components/AdvancedScreen'
import { NodeHistoryRow } from '../components/NodeHistoryRow'

/** The node's on-chain transactions, both of its wallets merged (light-app Transactions tab). */
export default function History() {
  const { t } = useTranslation()

  return (
    <AdvancedScreen title={t('Node history')}>
      <HistoryView />
    </AdvancedScreen>
  )
}

function HistoryView() {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const dates = useActivityDates()
  const history = useQuery(lightningQueries.nodeHistory(scope))
  // Rows name their assets from the node's list.
  const { providerAssets } = useLightningAssets(scope)
  const entries = providerAssets.data && history.data

  const refresh = () => Promise.all([history.refetch(), providerAssets.refetch()])

  if (!entries && (history.isError || providerAssets.isError)) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't load the node's transactions")}
          description={t('Something went wrong while reading the node. Try again.')}
          onRetry={() => void refresh()}
          isRetrying={history.isFetching || providerAssets.isFetching}
        />
      </UiPage>
    )
  }

  if (!entries) {
    return (
      <UiPage scrollEnabled={false}>
        <UiSkeleton label={t("Loading the node's transactions")}>
          <UiSkeleton.Line className='w-24' />
          <UiSkeleton.List rows={6} prefix='icon' hasDescription suffixLines={1} hasSeparators />
        </UiSkeleton>
      </UiPage>
    )
  }

  if (entries.length === 0) {
    return (
      <UiPage isCentered>
        <UiEmptyNoData title={t('No on-chain transactions yet.')} />
      </UiPage>
    )
  }

  // The node lists them newest first, so each day is one run of rows.
  const sections: { label: string; entries: LightningNodeHistoryEntry[] }[] = []

  for (const entry of entries) {
    const label = entry.transaction.blockHeight === null ? t('Pending') : dates.day(entry.at)
    const last = sections.at(-1)

    if (last?.label === label) last.entries.push(entry)
    else sections.push({ label, entries: [entry] })
  }

  return (
    <UiPage onRefresh={refresh} className='gap-5'>
      {sections.map(section => (
        <View key={section.label} className='gap-2'>
          <UiText variant='title-small' className='text-muted'>
            {section.label}
          </UiText>
          <ListGroup>
            {section.entries.map((entry, index) => (
              <Fragment key={entry.transaction.txid}>
                {index > 0 && <Separator />}
                <NodeHistoryRow entry={entry} />
              </Fragment>
            ))}
          </ListGroup>
        </View>
      ))}
    </UiPage>
  )
}
