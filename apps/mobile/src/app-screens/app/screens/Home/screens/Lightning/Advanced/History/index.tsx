import type { LightningNodeHistoryEntry } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { BottomSheet, Chip, ListGroup, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'
import { useLightningAssets } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { useSignedMsat } from '@/app-screens/app/screens/Home/hooks/use-signed-msat'
import { useLightningRouteChain } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import { shortId } from '@/helpers/formatters'
import { cn } from '@/theme/utils'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { NodeTransactionSheetContent } from './components/NodeTransactionSheetContent'

/**
 * The node's on-chain transactions, both of its wallets merged (light-app
 * Transactions tab). `txid` opens that transaction's details.
 */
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
  const { scope } = useLightningRouteChain()
  const history = useQuery(lightningQueries.nodeHistory(scope))
  // The tip counts confirmations.
  const node = useQuery(lightningQueries.node(scope))
  const { native, providerAssets } = useLightningAssets(scope)
  const { txid } = useLocalSearchParams<'/lightning/[chainId]/advanced/history'>()

  // Rows name their assets from the node's list.
  const nativeAssetId = providerAssets.data ? native?.assetId : undefined
  const entries = nativeAssetId === undefined ? undefined : history.data
  // The open transaction is the URL's, so a link from the feed opens it too.
  const selected = entries?.find(entry => entry.transaction.txid === txid)

  const refresh = () => Promise.all([history.refetch(), node.refetch(), providerAssets.refetch()])

  return (
    <>
      <UiPage isKeyboardAware onRefresh={refresh}>
        {(() => {
          if (!entries && (history.isError || providerAssets.isError)) {
            return (
              <UiEmptyError
                title={t("Couldn't load the node's transactions")}
                description={t('Something went wrong while reading the node. Try again.')}
                onRetry={() => void refresh()}
              />
            )
          }
          if (!entries) {
            return (
              <UiSkeleton label={t("Loading the node's transactions")}>
                <UiSkeleton.List rows={6} hasDescription suffixLines={2} hasSeparators />
              </UiSkeleton>
            )
          }
          if (!entries.length) return <UiEmptyNoData title={t('No on-chain transactions yet.')} />

          return (
            <ListGroup>
              {entries.map((entry, index) => (
                <Fragment key={entry.transaction.txid}>
                  {index > 0 && <Separator />}
                  <TransactionRow
                    entry={entry}
                    onPress={() => router.setParams({ txid: entry.transaction.txid })}
                  />
                </Fragment>
              ))}
            </ListGroup>
          )
        })()}
      </UiPage>
      {/* Mounted per transaction, presenting as it mounts; dismissing it drops the param. */}
      {selected && nativeAssetId !== undefined && (
        <BottomSheet
          key={selected.transaction.txid}
          initialDetentIndex={0}
          onDidDismiss={() => router.setParams({ txid: undefined })}
        >
          <NodeTransactionSheetContent
            entry={selected}
            nativeAssetId={nativeAssetId}
            tip={node.data?.blockHeight ?? null}
          />
        </BottomSheet>
      )}
    </>
  )
}

function TransactionRow({
  entry,
  onPress,
}: {
  entry: LightningNodeHistoryEntry
  onPress: () => void
}) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const { assetOf } = useLightningAssets(scope)
  const signed = useSignedMsat()
  const dates = useActivityDates()
  const { transaction, lines } = entry
  const isConfirmed = transaction.blockHeight !== null

  const when = (() => {
    if (transaction.blockHeight === null) return t('In mempool')
    if (transaction.time !== null) return dates.time(transaction.time)

    return t('Block {{height}}', { height: transaction.blockHeight })
  })()

  const confirmation = isConfirmed
    ? { label: t('Confirmed'), color: 'success' as const }
    : { label: t('Unconfirmed'), color: 'warning' as const }

  return (
    <UiListGroupPressableItem onPress={onPress} accessibilityHint={t('Shows the details')}>
      <ListGroup.ItemContent>
        <ListGroup.ItemTitle numberOfLines={1}>
          {shortId(transaction.txid, 6, 5)}
        </ListGroup.ItemTitle>
        <ListGroup.ItemDescription numberOfLines={1}>{when}</ListGroup.ItemDescription>
      </ListGroup.ItemContent>
      <ListGroup.ItemSuffix>
        <View className='items-end gap-0.5'>
          {lines.map(line => (
            <UiText
              key={line.assetId}
              variant='body-medium'
              className={cn(
                line.transfer && 'text-muted',
                !line.transfer && !line.amount.startsWith('-') && 'text-success',
              )}
            >
              {signed(line, assetOf(line.assetId))}
            </UiText>
          ))}
          <Chip size='sm' variant='soft' color={confirmation.color}>
            {confirmation.label}
          </Chip>
        </View>
      </ListGroup.ItemSuffix>
    </UiListGroupPressableItem>
  )
}
