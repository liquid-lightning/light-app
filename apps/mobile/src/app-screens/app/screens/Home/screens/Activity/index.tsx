import type { HeldTransaction } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { BottomSheet, type BottomSheetRef } from 'heroui-native'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { walletQueries } from '@/api/modules/wallet'
import { ActivityList } from '@/app-screens/app/screens/Home/components/ActivityList'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { useAssetIdParam } from '@/app-screens/app/screens/Home/hooks/use-asset-id-param'
import { useHomeAssets } from '@/app-screens/app/screens/Home/hooks/use-home-assets'

import { HeldRow } from './components/HeldRow'
import { HeldSheetContent } from './components/HeldSheetContent'

/**
 * The account's activity, with the transactions dapps signed but did not
 * send; `assetId` narrows both to one asset of the account. An id naming
 * none of its assets filters nothing.
 */
export default function Activity() {
  const { t } = useTranslation()
  const requestedAssetId = useAssetIdParam()
  const { scope } = useHome()
  const { assets } = useHomeAssets(scope)
  const asset = assets?.find(candidate => candidate.rawAssetId === requestedAssetId)
  const assetId = asset?.rawAssetId ?? null
  const held = useQuery(walletQueries.heldTransactions(scope))

  const sheetRef = useRef<BottomSheetRef>(null)
  const [selectedHeld, setSelectedHeld] = useState<HeldTransaction | null>(null)

  const openHeld = (transaction: HeldTransaction) => {
    setSelectedHeld(transaction)
    void sheetRef.current?.present()
  }

  const shownHeld = (held.data ?? []).filter(
    transaction =>
      assetId === null || transaction.holding.some(holding => holding.rawAssetId === assetId),
  )

  return (
    <>
      {asset && (
        <Stack.Screen options={{ title: t('{{symbol}} activity', { symbol: asset.symbol }) }} />
      )}
      <ActivityList
        rawAssetId={assetId}
        emptyDescription={
          assetId === null
            ? t('Send or receive tokens to get started.')
            : t('Transactions with this asset show here.')
        }
        leadingPending={shownHeld.map(transaction => ({
          key: `held-${transaction.txid}`,
          element: <HeldRow held={transaction} onPress={() => openHeld(transaction)} />,
        }))}
      />
      <BottomSheet ref={sheetRef}>
        {selectedHeld && (
          <HeldSheetContent
            held={selectedHeld}
            onReleased={() => void sheetRef.current?.dismiss()}
          />
        )}
      </BottomSheet>
    </>
  )
}
