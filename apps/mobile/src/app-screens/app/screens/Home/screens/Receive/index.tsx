import type { Holding } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { type ScopedChain, useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { assetChainId } from '@/helpers/caip'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { AddressPage } from './components/AddressPage'
import { ChooseNetwork } from './components/ChooseNetwork'
import { InvoicePage } from './components/InvoicePage'

/**
 * Receives the asset (`assetId`): first over which network, when there is more than one way, then
 * its address or a Lightning invoice. The choice is `via` in the URL, so back returns to it. An id
 * of no selected network leads back to Home.
 */
export default function Receive() {
  const assetId = useAssetIdParam()
  const selection = useWalletSelection()
  const holdings = useQuery({
    ...walletQueries.holdings(selection),
    select: ({ assets }) => assets?.find(candidate => candidate.assetId === assetId) ?? null,
  })
  const scopedChain =
    assetId === undefined
      ? undefined
      : selection.selected.find(({ chain }) => chain.id === assetChainId(assetId))

  if (!assetId || !scopedChain) return <Redirect href='/' />

  if (holdings.isPending) {
    return (
      <UiPage>
        <ReceiveSkeleton />
      </UiPage>
    )
  }

  // The address is known before the network was ever read, and whatever its read came to.
  if (!holdings.data) return <AddressPage scopedChain={scopedChain} holding={null} />

  return <ReceiveAsset key={assetId} scopedChain={scopedChain} holding={holdings.data} />
}

function ReceiveSkeleton() {
  const { t } = useTranslation()

  return (
    <UiSkeleton label={t('Loading')}>
      <UiSkeleton.Line className='w-1/2' />
      <UiSkeleton.List rows={2} hasDescription />
    </UiSkeleton>
  )
}

function ReceiveAsset({ scopedChain, holding }: { scopedChain: ScopedChain; holding: Holding }) {
  const { t } = useTranslation()
  const { scope } = scopedChain
  const { via } = useLocalSearchParams<{ via?: string }>()
  const lightning = useLightning(scope)
  const position = positionOf(holding, 'lightning')
  const canReceive = position?.amounts.canReceive ?? '0'
  const hasRoom = position?.hasChannel === true && canReceive !== '0'
  // The node's list says whether an asset without a channel could have one.
  const nodeAssets = useLightningAssets(scope, lightning.isEnabled && !hasRoom)
  const isOnLightning =
    lightning.isEnabled && (hasRoom || nodeAssets.find(holding.assetId) !== undefined)

  return (
    <>
      <Stack.Screen options={{ title: t('Receive {{symbol}}', { symbol: holding.symbol }) }} />
      {(() => {
        if (via === 'lightning' && hasRoom && lightning.isEnabled) {
          return <InvoicePage scope={scope} holding={holding} canReceive={canReceive} />
        }
        if (via === 'address') return <AddressPage scopedChain={scopedChain} holding={holding} />
        if (lightning.isPending) {
          return (
            <UiPage>
              <ReceiveSkeleton />
            </UiPage>
          )
        }
        // One way to receive: nothing to choose.
        if (!isOnLightning) return <AddressPage scopedChain={scopedChain} holding={holding} />

        return (
          <ChooseNetwork
            scopedChain={scopedChain}
            holding={holding}
            canReceive={hasRoom ? canReceive : null}
          />
        )
      })()}
    </>
  )
}
