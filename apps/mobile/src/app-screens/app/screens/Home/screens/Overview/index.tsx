import { useMutation } from '@tanstack/react-query'
import { BottomSheet, type BottomSheetRef, Card, SkeletonGroup } from 'heroui-native'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshControl, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'

import { refreshLightningData } from '@/api/modules/lightning'
import { useWalletSelection, walletMutations } from '@/api/modules/wallet'
import { PortfolioPlaceholder } from '@/app-screens/app/screens/Home/components/PortfolioPlaceholder'
import { useHomeAssets } from '@/app-screens/app/screens/Home/hooks/use-home-assets'
import { useAppPaddings } from '@/theme/utils'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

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
 * Home around the account's assets (plan §7.0.1): the assets carousel, every
 * family's assets on its selected network, the selected asset's actions and
 * newest activity, then each network's node once Lightning is enabled there. The selection
 * starts over on another account or network, which the header's switchers pick.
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

function OverviewPage() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { selected: scopedChains } = useWalletSelection()
  const { assets, portfolios, lightningChains } = useHomeAssets()
  const refreshPortfolios = useMutation(walletMutations.refreshPortfolios())
  // The carousel keeps its slide by asset when the list reorders, so the selection follows the
  // asset; only once that asset is gone does its last position stand in.
  const [selection, setSelection] = useState<{ id?: string; index: number }>({ index: 0 })
  const detailsRef = useRef<BottomSheetRef>(null)
  // The carousel writes where it is; the dots above it read it.
  const carouselProgress = useSharedValue(0)

  const selected =
    assets?.find(asset => asset.assetId === selection.id) ??
    assets?.[Math.min(selection.index, assets.length - 1)]
  const snapshots = portfolios.flatMap(portfolio => (portfolio.data ? [portfolio.data] : []))
  // The oldest sync stands for all: the amounts are no fresher than it.
  const syncedAt = snapshots.some(snapshot => snapshot.syncedAt === null)
    ? null
    : Math.min(...snapshots.map(snapshot => snapshot.syncedAt ?? 0))
  // Until one has data, the first network without any tells how its sync goes.
  const leadPortfolio = portfolios.find(portfolio => !portfolio.data?.data) ?? portfolios[0]

  return (
    <>
      <UiPage
        contentContainerStyle={{ paddingTop: 0, paddingBottom: 24 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshPortfolios.isPending}
            // light-app's pull reads the node's funds, invoices and payments too (`MainTab.kt:204-210`).
            onRefresh={() => {
              refreshPortfolios.mutate(scopedChains.map(({ scope }) => scope))
              for (const { scope } of lightningChains) void refreshLightningData(scope)
            }}
          />
        }
      >
        {(() => {
          // Until a sync produced data there are no assets, only how the sync goes.
          if (!assets || !selected || !leadPortfolio) {
            return (
              <PortfolioPlaceholder
                portfolio={leadPortfolio}
                emptyText={t('No assets yet')}
                skeleton={
                  <SkeletonGroup accessibilityLabel={t('Syncing…')} className='gap-6'>
                    <View className='gap-1'>
                      {/* Where the dots, the sync status and the amounts toggle go. */}
                      <View className='h-10' />
                      <AssetsCarouselSkeleton hasLightning={lightningChains.length > 0} />
                    </View>
                    {/* The asset's actions: Send and Receive. */}
                    <View className='flex-row gap-2'>
                      <UiSkeleton.Button className='flex-1' />
                      <UiSkeleton.Button className='flex-1' />
                    </View>
                    {/* The asset's newest activity. */}
                    <Card>
                      <Card.Header>
                        <UiSkeleton.Line className='w-24' />
                      </Card.Header>
                      <Card.Body className='pt-3'>
                        <UiSkeleton.Rows rows={3} prefix='icon' hasDescription />
                      </Card.Body>
                    </Card>
                  </SkeletonGroup>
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
                    {snapshots.length > 0 && (
                      <SyncStatus
                        isSyncing={
                          snapshots.some(snapshot => snapshot.isSyncing) ||
                          refreshPortfolios.isPending
                        }
                        syncedAt={syncedAt}
                      />
                    )}
                    <HiddenAmountsToggle />
                  </View>
                </View>
                {/* Edge to edge, so a slide swipes out of the page's padding. */}
                <View style={{ marginLeft: -appPaddings.left, marginRight: -appPaddings.right }}>
                  <AssetsCarousel
                    assets={assets}
                    selectedIndex={assets.indexOf(selected)}
                    progress={carouselProgress}
                    onSelect={index => setSelection({ id: assets[index]?.assetId, index })}
                    onOpenDetails={() => void detailsRef.current?.present()}
                    slideInset={{ left: appPaddings.left, right: appPaddings.right }}
                  />
                </View>
              </View>
              <AssetActions asset={selected} />
              <ActivityPreview
                key={selected.assetId}
                scopedChain={selected.scopedChain}
                assetId={selected.assetId}
              />
            </>
          )
        })()}

        {lightningChains.map(lightningChain => (
          <LightningNodeCard
            key={lightningChain.chain.id}
            lightningChain={lightningChain}
            showsNetwork={lightningChains.length > 1}
          />
        ))}
      </UiPage>
      <BottomSheet ref={detailsRef}>
        {selected && <AssetAboutContent asset={selected} />}
      </BottomSheet>
    </>
  )
}
