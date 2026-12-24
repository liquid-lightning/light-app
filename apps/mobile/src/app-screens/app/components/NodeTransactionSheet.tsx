import type { LightningNodeHistoryEntry, TrackedIo } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  type LucideIcon,
  RefreshCwIcon,
} from 'lucide-react-native'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, type ScrollViewInstance, useWindowDimensions, View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import type { ScopedChain } from '@/api/modules/wallet'
import { useNodeTransactionTitle } from '@/app-screens/app/hooks/use-node-transaction-title'
import { useSignedMsat } from '@/app-screens/app/hooks/use-signed-msat'
import { explorerTxUrl } from '@/common/chain-families'
import { CopyFactRow } from '@/common/CopyFactRow'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import { ExplorerButton } from '@/common/ExplorerButton'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { MoneyHead, MoneyHeadSkeleton, MoneyMark } from '@/common/MoneyHead'
import { shortId } from '@/helpers/formatters'
import UiBottomSheetControlled from '@/ui/UiBottomSheet/controlled'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

// The details scroll once they are taller than this share of the screen.
const MAX_CONTENT_SHARE = 0.7

type Props = {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** The network, with the account whose node it is. */
  scopedChain: ScopedChain
  txid: string
}

/** One on-chain transaction of the node's own wallets (light-app's expanded transaction card). */
export function NodeTransactionSheet({ isOpen, onOpenChange, scopedChain, txid }: Props) {
  const { t } = useTranslation()
  const { height } = useWindowDimensions()
  const scrollRef = useRef<ScrollViewInstance>(null)

  return (
    <UiBottomSheetControlled
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t('Transaction')}
      scrollableRef={scrollRef}
    >
      <ScrollView
        ref={scrollRef}
        style={{ maxHeight: height * MAX_CONTENT_SHARE, flexGrow: 0 }}
        contentContainerClassName='gap-5'
      >
        <NodeTransaction scopedChain={scopedChain} txid={txid} />
      </ScrollView>
    </UiBottomSheetControlled>
  )
}

function NodeTransaction({ scopedChain, txid }: Pick<Props, 'scopedChain' | 'txid'>) {
  const { t } = useTranslation()
  const { scope } = scopedChain
  const history = useQuery(lightningQueries.nodeHistory(scope))
  const { native } = useLightningAssets(scope)
  const entry = history.data?.find(({ transaction }) => transaction.txid === txid)

  if (entry && native) {
    return <Details scopedChain={scopedChain} entry={entry} nativeAssetId={native.assetId} />
  }

  // Read, and still not there: the node forgot it, or the list is behind.
  if (history.isError || (history.data && !history.isFetching)) {
    return (
      <UiEmptyError
        title={t("Couldn't load the node's transactions")}
        description={t('Something went wrong while reading the node. Try again.')}
        onRetry={() => void history.refetch()}
        isRetrying={history.isFetching}
      />
    )
  }

  return (
    <UiSkeleton label={t("Loading the node's transactions")}>
      <MoneyHeadSkeleton />
      <UiSkeleton.List rows={2} hasSeparators />
    </UiSkeleton>
  )
}

type DetailsProps = {
  scopedChain: ScopedChain
  entry: LightningNodeHistoryEntry
  nativeAssetId: string
}

function Details({ scopedChain: { chain, scope }, entry, nativeAssetId }: DetailsProps) {
  const { t } = useTranslation()
  // The tip counts confirmations.
  const tip = useQuery(lightningQueries.node(scope)).data?.blockHeight ?? null
  const { assetOf } = useLightningAssets(scope)
  const { format, unitLabel } = useMsatFormat()
  const signed = useSignedMsat()
  const titleOf = useNodeTransactionTitle()
  const { transaction, kind, lines } = entry
  const [main, ...others] = lines
  const nativeAsset = assetOf(nativeAssetId)
  const explorerUrl = explorerTxUrl(chain, transaction.txid)
  const assetWalletOutputs = transaction.assets?.outputs ?? []

  const icon = ((): LucideIcon => {
    if (kind === 'fee-top-up' || main?.transfer) return RefreshCwIcon

    return main?.amount.startsWith('-') ? ArrowUpRightIcon : ArrowDownLeftIcon
  })()

  const confirmations = (() => {
    if (transaction.blockHeight === null) return t('Unconfirmed')
    if (tip === null || tip < transaction.blockHeight) {
      return t('Block {{height}}', { height: transaction.blockHeight })
    }

    return String(tip - transaction.blockHeight + 1)
  })()

  const trackedNote =
    entry.inputs.length + entry.outputs.length > 0
      ? t('Only inputs and outputs tracked by your node are shown.')
      : t('No tracked inputs or outputs in this transaction.')

  const ioRows = (ios: TrackedIo[]) =>
    ios.map(({ index, utxo }) => ({
      key: `${utxo.txid}:${utxo.vout}:${index}`,
      label: `#${index} ${utxo.address ?? shortId(utxo.txid, 8, 0)}`,
      value: format(utxo.amount, nativeAsset, { hideable: false }),
    }))

  return (
    <>
      {main && (
        <MoneyHead
          mark={<MoneyMark icon={icon} />}
          label={titleOf({ kind, amount: main.amount, symbol: assetOf(main.assetId).symbol })}
          amount={{
            value: signed(main, assetOf(main.assetId), { bare: true }),
            unit: unitLabel(assetOf(main.assetId)),
          }}
        />
      )}

      <DetailList variant='secondary'>
        {others.map(line => (
          <DetailRow
            key={line.assetId}
            label={titleOf({ kind, amount: line.amount, symbol: assetOf(line.assetId).symbol })}
            value={signed(line, assetOf(line.assetId))}
          />
        ))}
        <DetailRow label={t('Confirmations')} value={confirmations} />
        {BigInt(entry.fee) > 0n && (
          <DetailRow
            label={t('Fee')}
            value={format(entry.fee, nativeAsset, { full: true, hideable: false })}
          />
        )}
        <CopyFactRow
          label={t('Transaction ID')}
          value={transaction.txid}
          copiedMessage={t('Transaction ID copied')}
        />
      </DetailList>

      <Amounts
        title={t('Asset wallet')}
        rows={assetWalletOutputs.map((output, index) => ({
          key: `${output.address}:${output.assetId}:${index}`,
          label: output.address || '—',
          value: signed({ amount: output.amount, transfer: false }, assetOf(output.assetId)),
        }))}
      />
      <Amounts title={t('Inputs')} rows={ioRows(entry.inputs)} />
      <Amounts title={t('Outputs')} rows={ioRows(entry.outputs)} />
      <UiText variant='body-small' className='text-muted px-1'>
        {trackedNote}
      </UiText>

      {explorerUrl && <ExplorerButton label={t('View on explorer')} url={explorerUrl} />}
    </>
  )
}

type AmountsProps = {
  title: string
  rows: { key: string; label: string; value: string }[]
}

/** The transaction's amounts of one kind, by the whole address each is at; nothing without any. */
function Amounts({ title, rows }: AmountsProps) {
  if (rows.length === 0) return null

  return (
    <View className='gap-2'>
      <UiText variant='overline2' className='text-muted tracking-widest uppercase'>
        {title}
      </UiText>
      <DetailList variant='secondary'>
        {rows.map(({ key, label, value }) => (
          <DetailRow key={key} label={label} value={value} />
        ))}
      </DetailList>
    </View>
  )
}
