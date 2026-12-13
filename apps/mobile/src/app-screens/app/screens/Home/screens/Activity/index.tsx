import type { HeldTransaction } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { BottomSheet, type BottomSheetRef } from 'heroui-native'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { walletQueries } from '@/api/modules/wallet'
import { ActivityList } from '@/app-screens/app/screens/Home/components/ActivityList'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'

import { HeldRow } from './components/HeldRow'
import { HeldSheetContent } from './components/HeldSheetContent'

/** Every asset's activity, with the transactions dapps signed but did not send. */
export default function Activity() {
  const { t } = useTranslation()
  const { scope } = useHome()
  const held = useQuery(walletQueries.heldTransactions(scope))

  const sheetRef = useRef<BottomSheetRef>(null)
  const [selectedHeld, setSelectedHeld] = useState<HeldTransaction | null>(null)

  const openHeld = (transaction: HeldTransaction) => {
    setSelectedHeld(transaction)
    void sheetRef.current?.present()
  }

  return (
    <>
      <ActivityList
        rawAssetId={null}
        emptyDescription={t('Send or receive tokens to get started.')}
        leadingPending={(held.data ?? []).map(transaction => ({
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
