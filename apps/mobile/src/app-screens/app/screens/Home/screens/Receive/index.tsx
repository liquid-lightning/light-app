import type { Holding, LightningInvoice } from '@repo/wallet-core'
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router'
import { Tabs } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { type ScopedChain, useWalletSelection } from '@/api/modules/wallet'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import { useLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import { trustOf } from '@/app-screens/app/screens/Home/asset-trust'
import { NetworkName } from '@/app-screens/app/screens/Home/components/NetworkName'
import { NetworkSelect } from '@/app-screens/app/screens/Home/components/NetworkSelect'
import { displayAssetOf, positionOf } from '@/app-screens/app/screens/Home/holdings'
import { useTokens } from '@/app-screens/app/screens/Home/hooks/use-tokens'
import {
  spreadOf,
  type Token,
  type TokenPlace,
  tokenWith,
} from '@/app-screens/app/screens/Home/tokens'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { assetChainId } from '@/helpers/caip'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { AddressPage } from './components/AddressPage'
import { CreatedInvoice } from './components/CreatedInvoice'
import { LightningPage } from './components/LightningPage'

/**
 * Receives a token on the network its `assetId` names, or whatever comes to a network not read
 * yet (`chainId`): to an address, or over Lightning with an invoice (`via`), the network named
 * over both and changed there. An id of no selected network leads back to Home.
 */
export default function Receive() {
  const assetId = useAssetIdParam()
  const params = useLocalSearchParams<{ chainId?: string | string[] }>()
  const { selected } = useWalletSelection()
  const { tokens, holdings } = useTokens()
  const chainId = assetId === undefined ? params.chainId : assetChainId(assetId)
  const scopedChain = selected.find(({ chain }) => chain.id === chainId)

  if (!scopedChain) return <Redirect href='/' />

  if (holdings.isPending) return <ReceiveSkeleton />

  const token =
    assetId === undefined
      ? tokens.find(({ lead }) => lead.isNative && lead.chainId === chainId)
      : tokenWith(tokens, assetId)

  return <ReceiveToken scopedChain={scopedChain} token={token ?? null} />
}

function ReceiveSkeleton() {
  const { t } = useTranslation()

  return (
    <UiPage>
      <UiSkeleton label={t('Loading')}>
        <UiSkeleton.Line className='w-1/2' />
        <UiSkeleton.List rows={2} hasDescription />
      </UiSkeleton>
    </UiPage>
  )
}

type TokenProps = {
  scopedChain: ScopedChain
  /** Null until its network is read. */
  token: Token | null
}

function ReceiveToken({ scopedChain, token }: TokenProps) {
  const { t } = useTranslation()
  // The address is known before the network was ever read. Once shown it stays: a read landing
  // meanwhile must not take the QR code away from whoever is scanning it.
  const [isAddressOnly] = useState(token === null)
  // Followed here, above what the channels and the node do: being paid is what fills the room up.
  const [created, setCreated] = useState<{ invoice: LightningInvoice; place: ReceivePlace } | null>(
    null,
  )
  const place = token?.places.find(
    candidate => candidate.scopedChain.chain.id === scopedChain.chain.id,
  )

  return (
    <>
      {token && (
        <Stack.Screen options={{ title: t('Receive {{symbol}}', { symbol: token.symbol }) }} />
      )}
      {(() => {
        if (isAddressOnly || !token || !place) {
          return (
            <AddressPage
              scopedChain={scopedChain}
              header={
                <View className='h-11 flex-row items-center justify-center gap-2'>
                  <NetworkName chain={scopedChain.chain} />
                </View>
              }
            />
          )
        }
        if (created) {
          return (
            <CreatedInvoice
              scope={created.place.scopedChain.scope}
              created={created.invoice}
              asset={displayAssetOf(created.place.holding)}
              onNew={() => setCreated(null)}
            />
          )
        }

        return (
          <ReceiveOn
            // Another network is another address, and an invoice of another node.
            key={place.assetId}
            token={token}
            place={place}
            onInvoiceCreated={(invoice, holding) =>
              setCreated({ invoice, place: { scopedChain: place.scopedChain, holding } })
            }
          />
        )
      })()}
    </>
  )
}

type ReceivePlace = { scopedChain: ScopedChain; holding: Holding }

type OnProps = {
  token: Token
  place: TokenPlace
  onInvoiceCreated: (invoice: LightningInvoice, holding: Holding) => void
}

// The ways in, in order; the URL's `via` picks one, the address unless it names the other.
const WAYS = ['address', 'lightning'] as const

/** One network of the token: its address, or an invoice of its node. */
function ReceiveOn({ token, place, onInvoiceCreated }: OnProps) {
  const { t } = useTranslation()
  const { via } = useLocalSearchParams<{ via?: string }>()
  const gates = useLightningChains()
  const { scopedChain } = place
  const gateOf = ({ scopedChain: { chain } }: TokenPlace) =>
    gates.find(gate => gate.scopedChain.chain.id === chain.id)
  const lightning = gateOf(place)
  const holding = place.state === 'held' ? place.holding : null
  const position = holding && positionOf(holding, 'lightning')
  const canReceive = position?.amounts.canReceive ?? '0'
  const hasRoom = position?.hasChannel === true && canReceive !== '0'
  // The node's list says whether an asset without a channel could have one.
  const nodeAssets = useLightningAssets(
    scopedChain.scope,
    lightning?.isEnabled === true && !hasRoom,
  )
  const isKnown = trustOf(token.lead) === 'known'
  const isOffered = (() => {
    // Where it is on another network of the token, this one says that it is not here.
    if (token.places.length > 1) return token.places.some(other => gateOf(other)?.isAvailable)
    if (lightning?.isEnabled) return hasRoom || nodeAssets.find(place.assetId) !== undefined

    // Before a node is there to ask, only a coin the app knows is offered it.
    return isKnown && lightning?.isAvailable === true && !lightning.isPending
  })()
  const way = WAYS.find(candidate => candidate === via && isOffered) ?? 'address'

  const header = (
    <View className='gap-4'>
      {isOffered && (
        <Tabs value={way} onValueChange={next => router.setParams({ via: next })}>
          <Tabs.List className='self-stretch'>
            <Tabs.Indicator />
            <Tabs.Trigger value='address' className='flex-1'>
              <Tabs.Label>{t('Address')}</Tabs.Label>
            </Tabs.Trigger>
            <Tabs.Trigger value='lightning' className='flex-1'>
              <Tabs.Label>{t('Lightning')}</Tabs.Label>
            </Tabs.Trigger>
          </Tabs.List>
        </Tabs>
      )}
      <NetworkSelect
        title={t('Receive on')}
        description={t('Use the same network as the sender.')}
        networks={receivablePlacesOf(token).map(({ scopedChain: { chain } }) => ({ chain }))}
        value={scopedChain.chain.id}
        onChange={chainId => {
          const next = token.places.find(other => other.scopedChain.chain.id === chainId)

          if (next) router.setParams({ assetId: next.assetId })
        }}
      />
    </View>
  )

  if (way === 'lightning') {
    return (
      <LightningPage
        header={header}
        place={place}
        symbol={token.symbol}
        canReceive={hasRoom ? canReceive : null}
        // A node that does not list the asset can't open a channel in it.
        isSupported={hasRoom || nodeAssets.find(place.assetId) !== undefined}
        isPending={
          lightning?.isPending === true || (!hasRoom && nodeAssets.providerAssets.isLoading)
        }
        status={lightning}
        onCreated={onInvoiceCreated}
      />
    )
  }

  return <AddressPage scopedChain={scopedChain} header={header} />
}

/** The networks the token can come in on: those it is on now first, as its page lists them. */
function receivablePlacesOf(token: Token) {
  const spread = spreadOf(token)

  return [...spread, ...token.places.filter(place => !spread.includes(place))]
}
