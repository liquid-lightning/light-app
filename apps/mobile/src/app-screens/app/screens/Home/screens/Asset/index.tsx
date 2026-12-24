import type { AssetId, Holding } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router'
import { Tabs } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { type ScopedChain, useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { LightningOffCard } from '@/app-screens/app/components/LightningOffCard'
import { TurnOnLightningSheet } from '@/app-screens/app/components/TurnOnLightningSheet'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { hasLightningPart } from '@/app-screens/app/screens/Home/asset-lightning'
import { AssetActions } from '@/app-screens/app/screens/Home/components/AssetActions'
import { explorerAssetUrl } from '@/common/chain-families'
import { assetChainId } from '@/helpers/caip'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'

import { ActivityTab } from './components/ActivityTab'
import { AssetHead } from './components/AssetHead'
import { AssetPlaceButtons } from './components/AssetPlaceButtons'
import { AssetSkeleton } from './components/AssetSkeleton'
import { AssetTotal } from './components/AssetTotal'
import { ExplorerHeaderButton } from './components/ExplorerHeaderButton'
import { FactChips } from './components/FactChips'
import { LightningTab } from './components/LightningTab'
import { TrustNotice } from './components/TrustNotice'

// The page's tabs, in order; the URL's `tab` picks one, Activity unless it names another shown.
const TABS = ['activity', 'lightning'] as const

/**
 * One asset (`assetId`) on its network: what it is (its head and fact chips), its total split
 * between the wallet and Lightning, what to know before trusting it, its Send and Receive and
 * where it shows, and its activity; once Lightning takes part in it, two tabs,
 * its activity and its Lightning, the URL's `tab` picking one. An id of no selected network, or
 * one the network does not hold, leads back to Home.
 */
export default function Asset() {
  const assetId = useAssetIdParam()
  const { selected } = useWalletSelection()
  const scopedChain =
    assetId === undefined
      ? undefined
      : selected.find(({ chain }) => chain.id === assetChainId(assetId))

  if (!assetId || !scopedChain) return <Redirect href='/' />

  return <AssetLoader key={assetId} scopedChain={scopedChain} assetId={assetId} />
}

function AssetLoader({ scopedChain, assetId }: { scopedChain: ScopedChain; assetId: AssetId }) {
  const { t } = useTranslation()
  const holdings = useQuery({
    ...walletQueries.holdings(useWalletSelection()),
    select: ({ assets, chains }) => ({
      holding: assets?.find(candidate => candidate.assetId === assetId),
      // A source of the asset's network still reads: the asset may show up yet.
      isReading:
        assets === null ||
        chains.some(
          chain =>
            chain.chainId === scopedChain.chain.id &&
            Object.values(chain.sources).some(source => source?.state === 'loading'),
        ),
    }),
  })
  const { data } = holdings

  const skeleton = (
    <UiPage scrollEnabled={false}>
      <AssetSkeleton />
    </UiPage>
  )

  if (data === undefined && holdings.isPending) return skeleton

  if (data === undefined) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't load this asset")}
          description={t('Try again in a moment.')}
          onRetry={() => void holdings.refetch()}
          isRetrying={holdings.isFetching}
        />
      </UiPage>
    )
  }

  if (!data.holding && data.isReading) return skeleton

  if (!data.holding) return <Redirect href='/' />

  return <AssetPage scopedChain={scopedChain} holding={data.holding} />
}

function AssetPage({ scopedChain, holding }: { scopedChain: ScopedChain; holding: Holding }) {
  const { t } = useTranslation()
  const { tab: pickedTab } = useLocalSearchParams<'/asset'>()
  const { chain, scope } = scopedChain
  const [isTurningOn, setIsTurningOn] = useState(false)
  // As Home's gauge: Lightning splits the total once it is on and takes part in the asset.
  const lightning = useLightning(scope)
  const showsLightning = lightning.isEnabled && hasLightningPart(holding)
  // Offered on the network and not turned on: told on its coin, where Lightning starts.
  const isLightningOff = lightning.isAvailable && lightning.status?.state === 'off'
  const tab =
    TABS.find(
      candidate => candidate === pickedTab && (candidate !== 'lightning' || showsLightning),
    ) ?? 'activity'
  const explorerUrl = explorerAssetUrl(chain, holding.assetId)

  // The head scrolls with the tab under it: the activity list's header, or the page's top.
  const header = (
    <View className='gap-4'>
      <AssetHead scopedChain={scopedChain} holding={holding} />
      <FactChips scopedChain={scopedChain} holding={holding} />
      <AssetTotal scopedChain={scopedChain} holding={holding} showsLightning={showsLightning} />
      <TrustNotice chain={chain} holding={holding} />
      <AssetActions holding={holding} />
      <AssetPlaceButtons holding={holding} />
      {isLightningOff && holding.isNative && (
        <LightningOffCard
          title={t('Lightning is off on {{network}}', { network: chain.name })}
          symbol={holding.symbol}
          onTurnOn={() => setIsTurningOn(true)}
        />
      )}
      {/* Without Lightning, the activity is the page: no tabs. */}
      {showsLightning && (
        <Tabs value={tab} onValueChange={next => router.setParams({ tab: next })}>
          {/* The track spans the page, its segments equal. */}
          <Tabs.List className='self-stretch'>
            <Tabs.Indicator />
            <Tabs.Trigger value='activity' className='flex-1'>
              <Tabs.Label>{t('Activity')}</Tabs.Label>
            </Tabs.Trigger>
            <Tabs.Trigger value='lightning' className='flex-1'>
              <Tabs.Label>{t('Lightning')}</Tabs.Label>
            </Tabs.Trigger>
          </Tabs.List>
        </Tabs>
      )}
    </View>
  )

  return (
    <>
      <Stack.Screen options={{ title: holding.symbol }} />
      {explorerUrl !== null && <ExplorerHeaderButton url={explorerUrl} />}
      {(() => {
        if (tab === 'activity') {
          return (
            <ActivityTab
              scopedChain={scopedChain}
              assetId={holding.assetId}
              header={<View className='pt-4'>{header}</View>}
            />
          )
        }

        return (
          <UiPage>
            {header}
            <LightningTab scopedChain={scopedChain} holding={holding} />
          </UiPage>
        )
      })()}
      <TurnOnLightningSheet
        isOpen={isTurningOn}
        onOpenChange={setIsTurningOn}
        networks={[scopedChain]}
      />
    </>
  )
}
