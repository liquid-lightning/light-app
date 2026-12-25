import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router'
import { Tabs } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { type ScopedChain, useWalletSelection } from '@/api/modules/wallet'
import { LightningOffCard } from '@/app-screens/app/components/LightningOffCard'
import { TurnOnLightningSheet } from '@/app-screens/app/components/TurnOnLightningSheet'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { AssetActions } from '@/app-screens/app/screens/Home/components/AssetActions'
import { useLightningPlaces } from '@/app-screens/app/screens/Home/hooks/use-lightning-places'
import { useTokens } from '@/app-screens/app/screens/Home/hooks/use-tokens'
import { mainPlaceOf, spreadOf, type Token, tokenWith } from '@/app-screens/app/screens/Home/tokens'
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
 * One token, named by its asset on any of its networks (`assetId`), on every network at once:
 * what it is (its head and fact chips), its total split between the wallet and Lightning and,
 * unfolded, between its networks, what to know before trusting it, its Send and Receive and where
 * it shows, and its activity; once Lightning takes part in it, two tabs, its activity and its
 * Lightning, the URL's `tab` picking one. An id of no selected network, or one the account does
 * not hold, leads back to Home.
 */
export default function Asset() {
  const { t } = useTranslation()
  const assetId = useAssetIdParam()
  const { selected } = useWalletSelection()
  const { tokens, holdings } = useTokens()
  const token = tokenWith(tokens, assetId)
  const chainId = assetId === undefined ? undefined : assetChainId(assetId)

  if (!selected.some(({ chain }) => chain.id === chainId)) return <Redirect href='/' />

  if (token) return <AssetPage key={token.id} token={token} />

  const { data } = holdings

  if (data === undefined && !holdings.isPending) {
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

  // A source of the asset's network still reads: the asset may show up yet.
  const isReading =
    !data?.assets ||
    data.chains.some(
      chain =>
        chain.chainId === chainId &&
        Object.values(chain.sources).some(source => source?.state === 'loading'),
    )

  if (!isReading) return <Redirect href='/' />

  return (
    <UiPage scrollEnabled={false}>
      <AssetSkeleton />
    </UiPage>
  )
}

function AssetPage({ token }: { token: Token }) {
  const { t } = useTranslation()
  const { tab: pickedTab } = useLocalSearchParams<'/asset'>()
  const [turningOn, setTurningOn] = useState<ScopedChain | null>(null)
  const isSpread = spreadOf(token).length > 1
  // What is said of one asset is said of the one with the most.
  const main = mainPlaceOf(token)
  const { chain, scope } = main.scopedChain
  const { holding } = main
  // As Home's gauge: Lightning splits the total once it is on and takes part in the asset.
  const lightningPlaces = useLightningPlaces(token)
  const showsLightning = lightningPlaces.length > 0
  const lightning = useLightning(scope)
  // Offered on the network and not turned on: told on its coin, where Lightning starts. Of
  // several networks, each one's sheet tells it.
  const isLightningOff =
    !isSpread && holding.isNative && lightning.isAvailable && lightning.status?.state === 'off'
  const tab =
    TABS.find(
      candidate => candidate === pickedTab && (candidate !== 'lightning' || showsLightning),
    ) ?? 'activity'
  const explorerUrl = isSpread ? null : explorerAssetUrl(chain, holding.assetId)

  // The head scrolls with the tab under it: the activity list's header, or the page's top.
  const header = (
    <View className='gap-4'>
      <AssetHead token={token} place={isSpread ? null : main} />
      <FactChips scopedChain={main.scopedChain} holding={holding} showsNetwork={!isSpread} />
      <AssetTotal
        token={token}
        lightningPlaces={lightningPlaces}
        onTurnOnLightning={setTurningOn}
      />
      <TrustNotice chain={chain} holding={holding} />
      <AssetActions token={token} />
      <AssetPlaceButtons holding={holding} />
      {isLightningOff && (
        <LightningOffCard
          title={t('Lightning is off on {{network}}', { network: chain.name })}
          symbol={token.symbol}
          onTurnOn={() => setTurningOn(main.scopedChain)}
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
      <Stack.Screen options={{ title: token.symbol }} />
      {explorerUrl !== null && <ExplorerHeaderButton url={explorerUrl} />}
      {(() => {
        if (tab === 'activity') {
          return <ActivityTab token={token} header={<View className='pt-4'>{header}</View>} />
        }

        return (
          <UiPage>
            {header}
            <LightningTab token={token} places={lightningPlaces} onTurnOnLightning={setTurningOn} />
          </UiPage>
        )
      })()}
      <TurnOnLightningSheet
        isOpen={turningOn !== null}
        onOpenChange={() => setTurningOn(null)}
        // Read as it opens: closing keeps its last content.
        networks={turningOn ? [turningOn] : []}
      />
    </>
  )
}
