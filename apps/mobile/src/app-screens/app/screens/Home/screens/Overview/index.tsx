import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import type { BottomSheetRef } from 'heroui-native'
import { useRef, useState } from 'react'
import { RefreshControl, View } from 'react-native'
import type { CarouselRef } from 'react-native-reanimated-carousel'

import { refreshLightningData } from '@/api/modules/lightning'
import { isFailedSource, useWalletSelection, walletMutations } from '@/api/modules/wallet'
import { useLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import {
  AssetActions,
  UnreadNetworkActions,
} from '@/app-screens/app/screens/Home/components/AssetActions'
import { AssetSearchSheet } from '@/app-screens/app/screens/Home/components/AssetSearchSheet'
import { AssetTrigger } from '@/app-screens/app/screens/Home/components/AssetTrigger'
import { sharesCoinName } from '@/app-screens/app/screens/Home/holdings'
import { useAssetOption } from '@/app-screens/app/screens/Home/hooks/use-asset-option'
import { useAssetPlaces } from '@/app-screens/app/screens/Home/hooks/use-asset-places'
import { useTokens } from '@/app-screens/app/screens/Home/hooks/use-tokens'
import { type Token, tokenWith } from '@/app-screens/app/screens/Home/tokens'
import { assetChoicesStore } from '@/store/modules/asset-choices'
import { useAppPaddings } from '@/theme/utils'
import { UiPage } from '@/ui/UiPage'

import { AccountSwitcher } from './components/AccountSwitcher'
import { ActivityPreview, ActivityPreviewSkeleton } from './components/ActivityPreview'
import { AssetsCarousel } from './components/AssetsCarousel'
import { AssetsCarouselDots } from './components/AssetsCarouselDots'
import { HeaderActions } from './components/HeaderActions'
import { HiddenAmountsToggle } from './components/HiddenAmountsToggle'
import { SyncStatus } from './components/SyncStatus'
import { assetsSlotsOf, onchainStatesOf, selectedSlotOf, type SlotSelection } from './slots'

/**
 * Home reads one asset like an instrument (plan §7.0.1): the selected asset over a gauge of its
 * total, split into the wallet's part and Lightning's, its channel and the channel's state
 * inside; the carousel swipes between the assets of every network shown, one on several of them
 * being one slide, and the asset list jumps to any of them. Tokens anyone could have sent wait in that list, which counts
 * the new ones. Then the asset's Send and Receive and its newest activity.
 * The gauge opens the asset's page, its state pill the page's Lightning. The selection starts
 * over on another account, which the header picks, or network, which Settings do; on the test
 * networks a mark says so and leads there.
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
  const { tokens, holdings } = useTokens()
  const lightningChains = useLightningChains().flatMap(({ scopedChain, isEnabled }) =>
    isEnabled ? [scopedChain] : [],
  )
  const refreshHoldings = useMutation(walletMutations.refreshHoldings())
  // The carousel keeps its slide by key when the slides change, so the selection follows the
  // slide; only once that slide is gone does its last position stand in.
  const [carouselSelection, setCarouselSelection] = useState<SlotSelection>({ index: 0 })
  const assetOptionOf = useAssetOption()
  const { placeOf, isNew } = useAssetPlaces()
  const markSeen = assetChoicesStore.useStore(state => state.markSeen)
  const searchRef = useRef<BottomSheetRef>(null)
  const carouselRef = useRef<CarouselRef>(null)

  const allSlots = assetsSlotsOf(scopedChains, holdings, tokens)
  const listed = allSlots.flatMap(slot => (slot.kind === 'token' ? [slot.token] : []))
  const newCount = listed.filter(({ lead }) => isNew(lead)).length
  // Every network keeps at least its native asset, its placeholder or its error.
  const slots = allSlots.filter(
    slot => slot.kind !== 'token' || placeOf(slot.token.lead) === 'home',
  )
  const selectedSlot = selectedSlotOf(slots, carouselSelection)
  const selectedIndex = Math.max(
    0,
    slots.findIndex(slot => slot === selectedSlot),
  )
  // Each network's wallet sync: the amounts are no fresher than the oldest.
  const onchainStates = onchainStatesOf(scopedChains, holdings.data)
  const isSyncing =
    holdings.isPending ||
    refreshHoldings.isPending ||
    onchainStates.some(
      state => state?.state === 'loading' || (state?.state === 'ready' && state.isRefreshing),
    )
  const syncedAts = onchainStates.map(state => (state?.state === 'ready' ? state.syncedAt : null))
  const namesWhere = (matches: (state: (typeof onchainStates)[number]) => boolean) =>
    scopedChains.flatMap(({ chain }, index) => (matches(onchainStates[index]) ? [chain.name] : []))
  const failedNames = namesWhere(isFailedSource)
  // Their part is missing from the amounts, unlike a network's that syncs over the last ones.
  const unreadNames = namesWhere(state => state?.state === 'loading')

  // Two networks may each have a coin of one name: only the network tells them apart.
  const networkNameOf = ({ lead }: Token) =>
    sharesCoinName(
      lead,
      listed.map(token => token.lead),
    )
      ? scopedChains.find(({ chain }) => chain.id === lead.chainId)?.chain.name
      : undefined

  return (
    <>
      <UiPage
        className='gap-4'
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
        <View className='gap-1.5'>
          {/* How the sync goes and the amounts toggle on one side; the carousel's dots on the other. */}
          <View className='h-8 flex-row items-center justify-between gap-3'>
            <View className='shrink flex-row items-center gap-1'>
              <SyncStatus
                isSyncing={isSyncing}
                syncedAts={syncedAts}
                failedNames={failedNames}
                unreadNames={unreadNames}
              />
              <HiddenAmountsToggle />
            </View>
            <AssetsCarouselDots count={slots.length} index={selectedIndex} />
          </View>
          <AssetTrigger
            holding={selectedSlot?.kind === 'token' ? selectedSlot.token.lead : undefined}
            network={selectedSlot?.kind === 'token' ? networkNameOf(selectedSlot.token) : undefined}
            {...(selectedSlot?.kind === 'error' && {
              failedName: selectedSlot.scopedChain.chain.name,
            })}
            newCount={newCount}
            onPress={() => void searchRef.current?.present()}
            isIconShared
          />
          {/* Edge to edge, so a slide swipes out of the page's padding. */}
          <View
            className='mt-3'
            style={{ marginLeft: -appPaddings.left, marginRight: -appPaddings.right }}
          >
            <AssetsCarousel
              ref={carouselRef}
              slots={slots}
              selectedIndex={selectedIndex}
              hasLightning={lightningChains.length > 0}
              onSelect={index => setCarouselSelection({ key: slots[index]?.key, index })}
              slideInset={{ left: appPaddings.left, right: appPaddings.right }}
            />
          </View>
        </View>

        {(() => {
          if (!selectedSlot) return null

          // A network still syncing, or failed to, has no asset to send yet; its address is known.
          if (selectedSlot.kind !== 'token') {
            return (
              <>
                <UnreadNetworkActions chainId={selectedSlot.scopedChain.chain.id} />
                {/* Of a failed one nothing is on its way: the slide says it is tried again. */}
                {selectedSlot.kind === 'placeholder' && <ActivityPreviewSkeleton />}
              </>
            )
          }

          return (
            <>
              <AssetActions token={selectedSlot.token} />
              <ActivityPreview key={selectedSlot.key} token={selectedSlot.token} />
            </>
          )
        })()}
      </UiPage>
      <AssetSearchSheet
        ref={searchRef}
        assets={listed.map(assetOptionOf)}
        selectedId={selectedSlot?.kind === 'token' ? selectedSlot.token.lead.assetId : undefined}
        onDismissed={() =>
          markSeen(listed.flatMap(({ lead }) => (placeOf(lead) === 'other' ? [lead.assetId] : [])))
        }
        onPick={assetId => {
          void searchRef.current?.dismiss()

          const key = tokenWith(listed, assetId)?.id
          const index = slots.findIndex(slot => slot.key === key)

          // A token kept off Home has no slide: its page is where it is looked at.
          if (index === -1) {
            router.push({ pathname: '/asset', params: { assetId } })

            return
          }

          carouselRef.current?.scrollTo({ index, animated: false })
          setCarouselSelection({ key, index })
        }}
      />
    </>
  )
}
