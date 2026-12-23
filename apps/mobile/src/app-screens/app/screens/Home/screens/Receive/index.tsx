import type { Holding, LightningInvoice } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type ScopedChain, useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { displayAssetOf, positionOf } from '@/app-screens/app/screens/Home/holdings'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { assetChainId } from '@/helpers/caip'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { AddressPage } from './components/AddressPage'
import { ChooseNetwork } from './components/ChooseNetwork'
import { CreatedInvoice } from './components/CreatedInvoice'
import { InvoiceForm } from './components/InvoiceForm'

/**
 * Receives the asset (`assetId`), or whatever comes to a network not read yet (`chainId`): first
 * over which network, when there is more than one way, then its address or a Lightning invoice. The
 * choice is `via` in the URL, so back returns to it. An id of no selected network leads back to
 * Home.
 */
export default function Receive() {
  const assetId = useAssetIdParam()
  const params = useLocalSearchParams<{ chainId?: string | string[] }>()
  const { selected } = useWalletSelection()
  const chainId = assetId === undefined ? params.chainId : assetChainId(assetId)
  const scopedChain = selected.find(({ chain }) => chain.id === chainId)

  if (!scopedChain) return <Redirect href='/' />

  return (
    <ReceiveLoader
      key={assetId ?? scopedChain.chain.id}
      scopedChain={scopedChain}
      assetId={assetId}
    />
  )
}

type LoaderProps = {
  scopedChain: ScopedChain
  /** The network's own coin unless set. */
  assetId: string | undefined
}

function ReceiveLoader({ scopedChain, assetId }: LoaderProps) {
  const chainId = scopedChain.chain.id
  const holdings = useQuery({
    ...walletQueries.holdings(useWalletSelection()),
    select: ({ assets }) =>
      assets?.find(candidate =>
        assetId === undefined
          ? candidate.isNative && candidate.chainId === chainId
          : candidate.assetId === assetId,
      ) ?? null,
  })

  if (holdings.isPending) {
    return (
      <UiPage>
        <ReceiveSkeleton />
      </UiPage>
    )
  }

  return <ReceiveAsset scopedChain={scopedChain} holding={holdings.data ?? null} />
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

type AssetProps = {
  scopedChain: ScopedChain
  /** Null until the asset's network is read. */
  holding: Holding | null
}

function ReceiveAsset({ scopedChain, holding }: AssetProps) {
  const { t } = useTranslation()
  const { scope } = scopedChain
  // The address is known before the network was ever read. Once shown it stays: a read landing
  // meanwhile must not take the QR code away from whoever is scanning it.
  const [isAddressOnly] = useState(holding === null)
  // Followed here, above what the channels and the node do: being paid is what fills the room up.
  const [created, setCreated] = useState<LightningInvoice | null>(null)

  return (
    <>
      {holding && (
        <Stack.Screen options={{ title: t('Receive {{symbol}}', { symbol: holding.symbol }) }} />
      )}
      {(() => {
        if (isAddressOnly || !holding) {
          return <AddressPage scopedChain={scopedChain} holding={holding} />
        }
        if (created) {
          return (
            <CreatedInvoice
              scope={scope}
              created={created}
              asset={displayAssetOf(holding)}
              onNew={() => setCreated(null)}
            />
          )
        }

        return (
          <ReceiveVia scopedChain={scopedChain} holding={holding} onInvoiceCreated={setCreated} />
        )
      })()}
    </>
  )
}

type ViaProps = {
  scopedChain: ScopedChain
  holding: Holding
  onInvoiceCreated: (invoice: LightningInvoice) => void
}

/** The way it comes in: the one there is, the one picked, or which one. */
function ReceiveVia({ scopedChain, holding, onInvoiceCreated }: ViaProps) {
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

  if (via === 'lightning' && hasRoom && lightning.isEnabled) {
    return (
      <InvoiceForm
        scope={scope}
        asset={displayAssetOf(holding)}
        canReceive={canReceive}
        onCreated={onInvoiceCreated}
      />
    )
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
}
