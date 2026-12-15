import type { LightningNodeTransaction } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { BottomSheet, type BottomSheetRef, Chip, ListGroup, Separator } from 'heroui-native'
import { Fragment, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'
import { useLightningAssets } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import {
  RegionEmpty,
  RegionFailed,
  RegionLoading,
  SkeletonList,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/RegionStates'
import { shortId } from '@/helpers/formatters'
import { cn } from '@/theme/utils'
import { UiText } from '@/ui/UiText'

import { NodeTransactionSheetContent } from './components/NodeTransactionSheetContent'
import { useSignedMsat } from './hooks/use-signed-msat'
import {
  type NodeTransactionSummary,
  summarizeNodeTransaction,
  trackLightningOutputs,
} from './node-transaction-summary'

type Entry = { transaction: LightningNodeTransaction; summary: NodeTransactionSummary }

/** The node's on-chain transactions, both of its wallets merged (light-app Transactions tab). */
export default function History() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Node history')}>
      <HistoryView />
    </LightningScreen>
  )
}

function HistoryView() {
  const { t } = useTranslation()
  const { scope } = useHome()
  const history = useQuery(lightningQueries.nodeHistory(scope))
  // The Lightning wallet's own outputs say which inputs and outputs are the node's.
  const utxos = useQuery(lightningQueries.utxos(scope))
  // The tip counts confirmations.
  const node = useQuery(lightningQueries.node(scope))
  const { native, providerAssets } = useLightningAssets(scope)
  const sheetRef = useRef<BottomSheetRef>(null)
  const [selected, setSelected] = useState<Entry | null>(null)

  // Rows name their assets from the node's list.
  const nativeAssetId = providerAssets.data ? native?.rawAssetId : undefined
  const entries = useMemo(() => {
    if (!history.data || !utxos.data || nativeAssetId === undefined) return undefined

    const tracked = trackLightningOutputs(utxos.data)

    return history.data.map(transaction => ({
      transaction,
      summary: summarizeNodeTransaction(transaction, tracked, nativeAssetId),
    }))
  }, [history.data, utxos.data, nativeAssetId])

  const refresh = () =>
    Promise.all([history.refetch(), utxos.refetch(), node.refetch(), providerAssets.refetch()])

  const open = (entry: Entry) => {
    setSelected(entry)
    void sheetRef.current?.present()
  }

  return (
    <>
      <PageFrame onRefresh={refresh}>
        {(() => {
          if (!entries && (history.isError || utxos.isError || providerAssets.isError)) {
            return (
              <RegionFailed
                title={t("Couldn't load the node's transactions")}
                description={t('Something went wrong while reading the node. Try again.')}
                onRetry={() => void refresh()}
              />
            )
          }
          if (!entries) {
            return (
              <RegionLoading label={t("Loading the node's transactions")}>
                <SkeletonList rows={6} hasDescription suffixLines={2} hasSeparators />
              </RegionLoading>
            )
          }
          if (!entries.length) return <RegionEmpty title={t('No on-chain transactions yet.')} />

          return (
            <ListGroup>
              {entries.map((entry, index) => (
                <Fragment key={entry.transaction.txid}>
                  {index > 0 && <Separator />}
                  <TransactionRow entry={entry} onPress={() => open(entry)} />
                </Fragment>
              ))}
            </ListGroup>
          )
        })()}
      </PageFrame>
      <BottomSheet ref={sheetRef}>
        {selected && nativeAssetId !== undefined && (
          <NodeTransactionSheetContent
            transaction={selected.transaction}
            summary={selected.summary}
            nativeAssetId={nativeAssetId}
            tip={node.data?.blockHeight ?? null}
          />
        )}
      </BottomSheet>
    </>
  )
}

function TransactionRow({ entry, onPress }: { entry: Entry; onPress: () => void }) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const { assetOf } = useLightningAssets(scope)
  const signed = useSignedMsat()
  const dates = useActivityDates()
  const { transaction, summary } = entry
  const isConfirmed = transaction.blockHeight !== null

  const when = (() => {
    if (transaction.blockHeight === null) return t('In mempool')
    if (transaction.time !== null) return dates.time(transaction.time)

    return t('Block {{height}}', { height: transaction.blockHeight })
  })()

  return (
    <ListGroup.Item onPress={onPress} accessibilityHint={t('Shows the details')}>
      <ListGroup.ItemContent>
        <ListGroup.ItemTitle numberOfLines={1}>
          {shortId(transaction.txid, 6, 5)}
        </ListGroup.ItemTitle>
        <ListGroup.ItemDescription numberOfLines={1}>{when}</ListGroup.ItemDescription>
      </ListGroup.ItemContent>
      <ListGroup.ItemSuffix>
        <View className='items-end gap-0.5'>
          {summary.lines.map(line => (
            <UiText
              key={line.rawAssetId}
              variant='body-medium'
              className={cn(
                line.transfer && 'text-muted',
                !line.transfer && line.msat >= 0n && 'text-success',
              )}
            >
              {signed(line, assetOf(line.rawAssetId))}
            </UiText>
          ))}
          <Chip size='sm' variant='soft' color={isConfirmed ? 'success' : 'warning'}>
            {isConfirmed ? t('Confirmed') : t('Unconfirmed')}
          </Chip>
        </View>
      </ListGroup.ItemSuffix>
    </ListGroup.Item>
  )
}
