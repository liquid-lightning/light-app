import { useMutation, useQuery } from '@tanstack/react-query'
import { BottomSheet, type BottomSheetRef } from 'heroui-native'
import { useRef, useState } from 'react'
import { RefreshControl, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'

import { refreshLightningData } from '@/api/modules/lightning'
import { useWalletSelection, walletMutations, walletQueries } from '@/api/modules/wallet'
import { useLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import { useAppPaddings } from '@/theme/utils'
import { UiPage } from '@/ui/UiPage'

import { AccountSwitcher } from './components/AccountSwitcher'
import { ActivityPreview, ActivityPreviewSkeleton } from './components/ActivityPreview'
import { AssetAboutContent } from './components/AssetAboutContent'
import { AssetActions, AssetActionsSkeleton } from './components/AssetActions'
import { AssetsCarousel } from './components/AssetsCarousel'
import { AssetsCarouselDots } from './components/AssetsCarouselDots'
import { HeaderActions } from './components/HeaderActions'
import { HiddenAmountsToggle } from './components/HiddenAmountsToggle'
import { SyncStatus } from './components/SyncStatus'
import { assetsSlotsOf, onchainStatesOf, selectedSlotOf, type SlotSelection } from './slots'

/**
 * Home around the account's assets (plan §7.0.1): the assets carousel, every
 * family's assets on its selected network, then the selected asset's actions and
 * newest activity. An asset's Lightning shows on its slide and in its sheet; the
 * node's channels and tools are in the account's settings. The selection starts
 * over on another account or network, which the header's switchers pick.
 */
export default function Overview() {
  const { accountGroup, selected } = useWalletSelection()

  return (
    <>
      <AccountSwitcher />
      <HeaderActions />
      <OverviewPage key={[accountGroup.id, ...selected.map(({ chain }) => chain.id)].join(':')} />
    </>
  )
}

/**
 * One layout from the first frame: a slide per selected network stands in while its wallet
 * syncs, so the slides, their dots and the sync status are there before the holdings land.
 */
function OverviewPage() {
  const appPaddings = useAppPaddings()
  const selection = useWalletSelection()
  const { selected: scopedChains } = selection
  const holdings = useQuery(walletQueries.holdings(selection))
  const lightningChains = useLightningChains().flatMap(({ scopedChain, isEnabled }) =>
    isEnabled ? [scopedChain] : [],
  )
  const refreshHoldings = useMutation(walletMutations.refreshHoldings())
  // The carousel keeps its slide by key when the slides change, so the selection follows the
  // slide; only once that slide is gone does its last position stand in.
  const [carouselSelection, setCarouselSelection] = useState<SlotSelection>({ index: 0 })
  const detailsRef = useRef<BottomSheetRef>(null)
  // The carousel writes where it is; the dots above it read it.
  const carouselProgress = useSharedValue(0)

  const slots = assetsSlotsOf(scopedChains, holdings)
  const selectedSlot = selectedSlotOf(slots, carouselSelection)
  // Each network's wallet sync: the amounts are no fresher than the oldest.
  const onchainStates = onchainStatesOf(scopedChains, holdings.data)
  const isSyncing =
    holdings.isPending ||
    refreshHoldings.isPending ||
    onchainStates.some(
      state => state?.state === 'loading' || (state?.state === 'ready' && state.isRefreshing),
    )
  const syncedAts = onchainStates.map(state => (state?.state === 'ready' ? state.syncedAt : null))

  return (
    <>
      <UiPage
        contentContainerStyle={{ paddingTop: 0, paddingBottom: 24 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshHoldings.isPending}
            // light-app's pull reads the node's funds, invoices and payments too (`MainTab.kt:204-210`).
            onRefresh={() => {
              refreshHoldings.mutate(selection)
              for (const { scope } of lightningChains) void refreshLightningData(scope)
            }}
          />
        }
      >
        <View className='gap-1'>
          {/* The carousel's dots on one side; how the sync goes and the amounts toggle on the other. */}
          <View className='flex-row items-center justify-between gap-3'>
            <AssetsCarouselDots count={slots.length} progress={carouselProgress} />
            <View className='ml-auto shrink flex-row items-center gap-1'>
              <SyncStatus isSyncing={isSyncing} syncedAts={syncedAts} />
              <HiddenAmountsToggle />
            </View>
          </View>
          {/* Edge to edge, so a slide swipes out of the page's padding. */}
          <View style={{ marginLeft: -appPaddings.left, marginRight: -appPaddings.right }}>
            <AssetsCarousel
              slots={slots}
              selectedIndex={Math.max(
                0,
                slots.findIndex(slot => slot === selectedSlot),
              )}
              hasLightning={lightningChains.length > 0}
              progress={carouselProgress}
              onSelect={index => setCarouselSelection({ key: slots[index]?.key, index })}
              onOpenDetails={() => void detailsRef.current?.present()}
              slideInset={{ left: appPaddings.left, right: appPaddings.right }}
            />
          </View>
        </View>

        {(() => {
          // A network still syncing, or failed to, has no asset to act on yet.
          if (selectedSlot?.kind !== 'holding') {
            return (
              <>
                <AssetActionsSkeleton />
                <ActivityPreviewSkeleton />
              </>
            )
          }

          return (
            <>
              <AssetActions holding={selectedSlot.holding} />
              <ActivityPreview
                key={selectedSlot.key}
                scopedChain={selectedSlot.scopedChain}
                assetId={selectedSlot.holding.assetId}
              />
            </>
          )
        })()}
      </UiPage>
      <BottomSheet ref={detailsRef}>
        {selectedSlot?.kind === 'holding' && (
          <AssetAboutContent
            // Another asset's sheet starts over, its channel close included.
            key={selectedSlot.key}
            holding={selectedSlot.holding}
            scopedChain={selectedSlot.scopedChain}
            onLeave={async () => {
              await detailsRef.current?.dismiss()
            }}
          />
        )}
      </BottomSheet>
    </>
  )
}
