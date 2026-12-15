import { useMutation } from '@tanstack/react-query'
import { BottomSheet, type BottomSheetRef } from 'heroui-native'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshControl, ScrollView, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'

import { refreshLightningData } from '@/api/modules/lightning'
import { useWalletSelection, walletMutations } from '@/api/modules/wallet'
import { PortfolioPlaceholder } from '@/app-screens/app/screens/Home/components/PortfolioPlaceholder'
import { useHomeAssets } from '@/app-screens/app/screens/Home/hooks/use-home-assets'
import { useAppPaddings } from '@/theme/utils'

import { AccountSwitcher } from './components/AccountSwitcher'
import { ActivityPreview } from './components/ActivityPreview'
import { AssetAboutContent } from './components/AssetAboutContent'
import { AssetActions } from './components/AssetActions'
import { AssetsCarousel, AssetsCarouselSkeleton } from './components/AssetsCarousel'
import { AssetsCarouselDots } from './components/AssetsCarouselDots'
import { HeaderActions } from './components/HeaderActions'
import { HiddenAmountsToggle } from './components/HiddenAmountsToggle'
import { LightningNodeCard } from './components/LightningNodeCard'
import { SyncStatus } from './components/SyncStatus'

/**
 * Home around the account's assets (plan §7.0.1): the assets carousel, the
 * selected asset's actions and newest activity, then the node once Lightning
 * is enabled. The selection starts over on another account or network, which
 * the header's switchers pick.
 */
export default function Overview() {
  const { accountGroup, chain } = useWalletSelection()

  return (
    <>
      <AccountSwitcher />
      <HeaderActions />
      <OverviewPage key={`${accountGroup.id}:${chain.id}`} />
    </>
  )
}

function OverviewPage() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { scope } = useWalletSelection()
  const { assets, portfolio, isLightningEnabled } = useHomeAssets(scope)
  const refreshPortfolio = useMutation(walletMutations.refreshPortfolio())
  // The carousel keeps its slide by asset when the list reorders, so the selection follows the
  // asset; only once that asset is gone does its last position stand in.
  const [selection, setSelection] = useState<{ id?: string; index: number }>({ index: 0 })
  const detailsRef = useRef<BottomSheetRef>(null)
  // The carousel writes where it is; the dots above it read it.
  const carouselProgress = useSharedValue(0)

  const selected =
    assets?.find(asset => asset.rawAssetId === selection.id) ??
    assets?.[Math.min(selection.index, assets.length - 1)]
  const snapshot = portfolio.data

  return (
    <>
      <ScrollView
        className='bg-background flex-1'
        // The system insets the content by the safe area, the header and the tab bar.
        contentInsetAdjustmentBehavior='automatic'
        contentContainerClassName='gap-6 pb-6'
        contentContainerStyle={{ paddingHorizontal: appPaddings.left }}
        refreshControl={
          <RefreshControl
            refreshing={refreshPortfolio.isPending}
            // light-app's pull reads the node's funds, invoices and payments too (`MainTab.kt:204-210`).
            onRefresh={() => {
              refreshPortfolio.mutate(scope)
              void refreshLightningData(scope)
            }}
          />
        }
      >
        {(() => {
          // Until a sync produced data there are no assets, only how the sync goes.
          if (!assets || !selected) {
            return (
              <PortfolioPlaceholder
                portfolio={portfolio}
                emptyText={t('No assets yet')}
                skeleton={
                  <View className='gap-1'>
                    {/* Where the dots, the sync status and the amounts toggle go. */}
                    <View className='h-10' />
                    <AssetsCarouselSkeleton accessibilityLabel={t('Syncing…')} />
                  </View>
                }
              />
            )
          }

          return (
            <>
              <View className='gap-1'>
                {/* The carousel's dots on one side; how the sync goes and the amounts toggle on the other. */}
                <View className='flex-row items-center justify-between gap-3'>
                  <AssetsCarouselDots count={assets.length} progress={carouselProgress} />
                  <View className='ml-auto shrink flex-row items-center gap-1'>
                    {snapshot && (
                      <SyncStatus
                        isSyncing={snapshot.isSyncing || refreshPortfolio.isPending}
                        syncedAt={snapshot.syncedAt}
                      />
                    )}
                    <HiddenAmountsToggle />
                  </View>
                </View>
                <AssetsCarousel
                  assets={assets}
                  selectedIndex={assets.indexOf(selected)}
                  progress={carouselProgress}
                  onSelect={index => setSelection({ id: assets[index]?.rawAssetId, index })}
                  onOpenDetails={() => void detailsRef.current?.present()}
                />
              </View>
              <AssetActions asset={selected} />
              <ActivityPreview key={selected.rawAssetId} rawAssetId={selected.rawAssetId} />
            </>
          )
        })()}

        {isLightningEnabled && <LightningNodeCard />}
      </ScrollView>
      <BottomSheet ref={detailsRef}>
        {selected && <AssetAboutContent asset={selected} />}
      </BottomSheet>
    </>
  )
}
