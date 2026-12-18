import type { AssetId } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { SkeletonGroup, Tabs } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { type ScopedChain, useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { receiveAddressViews } from '@/common/chain-families'
import { assetChainId } from '@/helpers/caip'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { LightningPanel } from './components/LightningPanel'

// The address QR code's side: its modules and quiet zone, as `QrSharePanel` draws them.
const QR_SKELETON_SIZE = 252

const LIGHTNING_TAB = 'lightning'

/**
 * The selected account's addresses to receive the asset (`assetId`) on its
 * network, as the network's family offers them, and with Lightning on and a
 * live channel in the asset, a Lightning invoice. The address serves every
 * asset of the network; `assetId` preselects what the invoice asks for, still
 * editable among the assets with a live channel. An asset the wallet does not
 * hold, only the node, opens on the invoice. An id of no selected network leads
 * back to Home.
 */
export default function Receive() {
  const assetId = useAssetIdParam()
  const { selected } = useWalletSelection()
  const scopedChain =
    assetId === undefined
      ? undefined
      : selected.find(({ chain }) => chain.id === assetChainId(assetId))

  if (!assetId || !scopedChain) return <Redirect href='/' />

  return <ReceivePage key={assetId} scopedChain={scopedChain} assetId={assetId} />
}

function ReceivePage({ scopedChain, assetId }: { scopedChain: ScopedChain; assetId: AssetId }) {
  const { t } = useTranslation()
  const selection = useWalletSelection()
  const { accountGroup } = selection
  // The tab the user picked, kept in the URL: one of the family's address views or Lightning.
  const { tab: pickedTab } = useLocalSearchParams<'/receive'>()
  const { chain, scope } = scopedChain
  const receiveAddress = useQuery(walletQueries.receiveAddress(scope))
  const holding = useQuery({
    ...walletQueries.holdings(selection),
    select: holdings => holdings.assets?.find(candidate => candidate.assetId === assetId),
  }).data
  // Lightning receives only in an asset the node has a live channel in.
  const channelAssetIds = useQuery({
    ...walletQueries.holdings(selection),
    select: holdings =>
      (holdings.assets ?? [])
        .filter(
          candidate =>
            candidate.chainId === chain.id && positionOf(candidate, 'lightning')?.hasChannel,
        )
        .map(candidate => candidate.assetId),
  }).data
  const isLightningOn = useLightning(scope).isEnabled && channelAssetIds?.includes(assetId) === true
  const views = receiveAddressViews(chain.family, t)
  const [defaultView] = views
  // One address and no Lightning: nothing to pick between.
  const hasTabs = views.length > 1 || isLightningOn
  // Held, though not by the wallet itself once it has read the network.
  const isLightningOnly =
    holding !== undefined &&
    !holding.pending.includes('onchain') &&
    positionOf(holding, 'onchain') === undefined

  const { data } = receiveAddress

  if (!data && receiveAddress.isPending) {
    return (
      <UiPage scrollEnabled={false}>
        <UiSkeleton label={t('Loading the receive address')}>
          <SkeletonGroup.Item className='h-5 w-1/2 rounded-md' />
          {/* The address views and Lightning are known already, so the tabs are too. */}
          {hasTabs && <SkeletonGroup.Item className='h-10 rounded-full' />}
          <View className='gap-4'>
            <SkeletonGroup.Item className='my-2.5 h-5 w-40 rounded-md' />
            <SkeletonGroup.Item
              className='self-center rounded-lg'
              style={{ width: QR_SKELETON_SIZE, height: QR_SKELETON_SIZE }}
            />
            <SkeletonGroup.Item className='h-5 rounded-md' />
            <View className='flex-row gap-3'>
              <UiSkeleton.Button className='flex-1' />
              <UiSkeleton.Button className='flex-1' />
            </View>
          </View>
        </UiSkeleton>
      </UiPage>
    )
  }

  if (!data) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't derive a receive address. Try again.")}
          onRetry={() => void receiveAddress.refetch()}
          isRetrying={receiveAddress.isFetching}
        />
      </UiPage>
    )
  }

  return (
    <UiPage isKeyboardAware>
      <UiText variant='body-medium' className='text-muted'>
        {t('Account: {{account}} • {{network}}', {
          account: accountGroup.name,
          network: chain.name,
        })}
      </UiText>

      {(() => {
        if (!hasTabs) return defaultView.render(data)

        const knownTab = [LIGHTNING_TAB, ...views.map(view => view.value)].find(
          value => value === pickedTab,
        )
        const tab = knownTab ?? (isLightningOnly ? LIGHTNING_TAB : defaultView.value)
        // Lightning off, or no live channel in the asset, under the open tab falls back to the first one.
        const shownTab = tab === LIGHTNING_TAB && !isLightningOn ? defaultView.value : tab

        return (
          <Tabs
            value={shownTab}
            onValueChange={next => router.setParams({ tab: next })}
            className='gap-6'
          >
            <Tabs.List>
              <Tabs.Indicator />
              {views.map(view => (
                <Tabs.Trigger key={view.value} value={view.value}>
                  <Tabs.Label>{view.label}</Tabs.Label>
                </Tabs.Trigger>
              ))}
              {isLightningOn && (
                <Tabs.Trigger value={LIGHTNING_TAB}>
                  <Tabs.Label>{t('Lightning')}</Tabs.Label>
                </Tabs.Trigger>
              )}
            </Tabs.List>
            {views.map(view => (
              <Tabs.Content key={view.value} value={view.value}>
                {view.render(data)}
              </Tabs.Content>
            ))}
            {isLightningOn && (
              <Tabs.Content value={LIGHTNING_TAB}>
                <LightningPanel
                  scope={scope}
                  channelAssetIds={channelAssetIds ?? []}
                  requestedAssetId={assetId}
                />
              </Tabs.Content>
            )}
          </Tabs>
        )
      })()}
    </UiPage>
  )
}
