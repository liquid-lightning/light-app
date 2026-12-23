import type { AssetId } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { Button } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import {
  type ScopedChain,
  useWalletSelection,
  walletMutations,
  walletQueries,
} from '@/api/modules/wallet'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import { useActivityFeed } from '@/app-screens/app/screens/Home/hooks/use-activity-feed'
import { emitter } from '@/core'
import { assetChainId } from '@/helpers/caip'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'

import { EntryDetails } from './components/EntryDetails'
import { HeldDetails } from './components/HeldDetails'
import { TransactionSkeleton } from './components/TransactionSkeleton'

type PageProps = {
  scopedChain: ScopedChain
  assetId: AssetId
  txid: string
}

/** The `txid` search param: a deep link may put anything there; only a single non-empty value counts. */
function useTxidParam(): string | undefined {
  const { txid } = useLocalSearchParams<{ txid?: string | string[] }>()

  return typeof txid === 'string' && txid !== '' ? txid : undefined
}

/**
 * One transaction (`txid`) told from one asset (`assetId`): a wallet transaction of the asset's
 * feed, or one a dapp signed and did not send. An asset of no selected network leads back to
 * Home.
 */
export default function Transaction() {
  const assetId = useAssetIdParam()
  const txid = useTxidParam()
  const { selected } = useWalletSelection()
  const scopedChain =
    assetId === undefined
      ? undefined
      : selected.find(({ chain }) => chain.id === assetChainId(assetId))

  if (!assetId || !txid || !scopedChain) return <Redirect href='/' />

  return (
    <TransactionPage
      key={`${assetId}-${txid}`}
      scopedChain={scopedChain}
      assetId={assetId}
      txid={txid}
    />
  )
}

function TransactionPage({ scopedChain, assetId, txid }: PageProps) {
  const { t } = useTranslation()
  const { scope } = scopedChain
  const feed = useActivityFeed(scope, assetId)
  const heldTransactions = useQuery(walletQueries.heldTransactions(scope))
  const release = useMutation(walletMutations.releaseHeldTransaction())

  const feedItem = [...feed.pending, ...feed.confirmed].find(
    item => item.source === 'wallet' && item.entry.txid === txid,
  )
  const held = heldTransactions.data?.find(transaction => transaction.txid === txid)

  // The mutation cache records the failure; this page only tells the user.
  const releaseCoins = async () => {
    try {
      await release.mutateAsync({ ...scope, txid })
      router.back()
    } catch {
      void emitter.emit('error', { message: t("Couldn't release the coins. Try again.") })
    }
  }

  return (() => {
    if (feedItem?.source === 'wallet') {
      return (
        <EntryDetails
          entry={feedItem.entry}
          node={feedItem.node}
          scopedChain={scopedChain}
          assetId={assetId}
        />
      )
    }

    if (held) {
      return (
        <HeldDetails
          held={held}
          scopedChain={scopedChain}
          assetId={assetId}
          isReleasing={release.isPending}
          onRelease={() => void releaseCoins()}
        />
      )
    }

    // The released transaction leaves the held list before the page goes back.
    if (release.isPending || release.isSuccess) return null

    const isHistoryLoading = feed.history.data === undefined && feed.history.isPending
    const isHeldLoading = heldTransactions.data === undefined && heldTransactions.isPending
    if (isHistoryLoading || isHeldLoading) {
      return (
        <UiPage>
          <TransactionSkeleton />
        </UiPage>
      )
    }

    if (feed.history.data === undefined && feed.history.isError) {
      return (
        <UiPage isCentered>
          <UiEmptyError
            title={t("Couldn't load the transaction")}
            description={t('Try again in a moment.')}
            onRetry={() => void feed.refresh()}
            isRetrying={feed.history.isFetching}
          />
        </UiPage>
      )
    }

    // A held transaction may be the one asked for: its list failing is no answer either.
    if (heldTransactions.data === undefined && heldTransactions.isError) {
      return (
        <UiPage isCentered>
          <UiEmptyError
            title={t("Couldn't load the transaction")}
            description={t('Try again in a moment.')}
            onRetry={() => void heldTransactions.refetch()}
            isRetrying={heldTransactions.isFetching}
          />
        </UiPage>
      )
    }

    return (
      <UiPage isCentered>
        <UiEmpty>
          <UiEmptyHeader>
            <UiEmptyTitle>{t('Transaction not found')}</UiEmptyTitle>
            <UiEmptyDescription>
              {t("This account's activity on this network doesn't list it.")}
            </UiEmptyDescription>
          </UiEmptyHeader>
          <Button variant='secondary' onPress={() => router.back()}>
            {t('Back to activity')}
          </Button>
        </UiEmpty>
      </UiPage>
    )
  })()
}
