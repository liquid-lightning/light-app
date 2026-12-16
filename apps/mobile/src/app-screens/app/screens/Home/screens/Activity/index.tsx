import type { AssetId, HeldTransaction } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, Stack } from 'expo-router'
import { BottomSheet, type BottomSheetRef } from 'heroui-native'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type ScopedChain, useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { useAssetIdParam } from '@/app-screens/app/screens/Home/hooks/use-asset-id-param'
import { ActivityList } from '@/app-screens/app/screens/Home/screens/Activity/components/ActivityList'
import { assetChainId } from '@/helpers/caip'

import { HeldRow } from './components/HeldRow'
import { HeldSheetContent } from './components/HeldSheetContent'

/**
 * One asset's activity (`assetId`) on its network, with the transactions dapps
 * signed but did not send. An id of no selected network leads back to Home.
 */
export default function Activity() {
  const assetId = useAssetIdParam()
  const { selected } = useWalletSelection()
  const scopedChain =
    assetId === undefined
      ? undefined
      : selected.find(({ chain }) => chain.id === assetChainId(assetId))

  if (!assetId || !scopedChain) return <Redirect href='/' />

  return <AssetActivity key={assetId} scopedChain={scopedChain} assetId={assetId} />
}

function AssetActivity({ scopedChain, assetId }: { scopedChain: ScopedChain; assetId: AssetId }) {
  const { t } = useTranslation()
  const { scope } = scopedChain
  const asset = useQuery({
    ...walletQueries.holdings(useWalletSelection()),
    select: holdings => holdings.assets?.find(candidate => candidate.assetId === assetId),
  }).data
  const held = useQuery(walletQueries.heldTransactions(scope))

  const sheetRef = useRef<BottomSheetRef>(null)
  const [selectedHeld, setSelectedHeld] = useState<HeldTransaction | null>(null)

  const openHeld = (transaction: HeldTransaction) => {
    setSelectedHeld(transaction)
    void sheetRef.current?.present()
  }

  const shownHeld = (held.data ?? []).filter(transaction =>
    transaction.holding.some(holding => holding.assetId === assetId),
  )

  return (
    <>
      {asset && (
        <Stack.Screen options={{ title: t('{{symbol}} activity', { symbol: asset.symbol }) }} />
      )}
      <ActivityList
        scopedChain={scopedChain}
        assetId={assetId}
        emptyDescription={t('Transactions with this asset show here.')}
        onRefresh={held.refetch}
        leadingPending={shownHeld.map(transaction => ({
          key: `held-${transaction.txid}`,
          element: (
            <HeldRow held={transaction} scope={scope} onPress={() => openHeld(transaction)} />
          ),
        }))}
      />
      <BottomSheet ref={sheetRef}>
        {selectedHeld && (
          <HeldSheetContent
            held={selectedHeld}
            scope={scope}
            onReleased={() => void sheetRef.current?.dismiss()}
          />
        )}
      </BottomSheet>
    </>
  )
}
