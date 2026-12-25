import type { AssetId } from '@repo/wallet-core'
import { PressableFeedback } from 'heroui-native'
import { ChevronDownIcon, ChevronUpIcon, TriangleAlertIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { AssetAmount } from '@/app-screens/app/screens/Home/components/AssetAmount'
import { SplitLegend } from '@/app-screens/app/screens/Home/components/SplitLegend'
import { useAssetTotal } from '@/app-screens/app/screens/Home/hooks/use-asset-total'
import {
  type HeldPlace,
  placeTotalOf,
  spreadOf,
  type Token,
} from '@/app-screens/app/screens/Home/tokens'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { NetworkSheet } from './components/NetworkSheet'
import { NetworksSheet } from './components/NetworksSheet'
import { NodeSheet } from './components/NodeSheet'
import { NodesSheet } from './components/NodesSheet'
import { SplitGroove } from './components/SplitGroove'
import { UnfoldingBars } from './components/UnfoldingBars'

type Props = {
  token: Token
  /** The networks where Lightning takes part in it: the total splits into its three places. */
  lightningPlaces: readonly HeldPlace[]
  /** Opens the page's sheet that turns Lightning on. */
  onTurnOnLightning: (network: ScopedChain) => void
}

/** The one sheet open over the page; others may open over it. */
type Sheet = { kind: 'network'; assetId: AssetId } | { kind: 'networks' } | { kind: 'node' }

/**
 * The token's total in display numerals, then, once Lightning takes part in it, the groove of
 * its split (the wallet's part in ink, the node's in Muted, Lightning's in the accent) and the
 * three parts named under it, as Home's gauge names them. With money on several networks a button
 * unfolds the groove into one per network and folds it back, which is all it does: a network
 * opens its own sheet. "On node" opens what the node holds, or which node.
 */
export function AssetTotal({ token, lightningPlaces, onTurnOnLightning }: Props) {
  const { t } = useTranslation()
  const { total, unit } = useAssetTotal(token)
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const [isOpen, setIsOpen] = useState(false)
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const places = spreadOf(token)
  const isSpread = places.length > 1
  const showsLightning = lightningPlaces.length > 0
  const amounts = places.flatMap(place =>
    place.state === 'held' ? [BigInt(placeTotalOf(token, place))] : [],
  )
  // The longest bar is the network with the most.
  const whole = amounts.reduce((most, amount) => (amount > most ? amount : most), 0n).toString()
  const [firstNode, ...otherNodes] = lightningPlaces
  const close = () => setSheet(null)

  return (
    <View className='gap-3'>
      <View className='flex-row items-center gap-3'>
        <View
          className='flex-1'
          accessible
          accessibilityLabel={
            isHidden
              ? t('{{symbol}}, amount hidden', { symbol: token.symbol })
              : t('{{amount}} {{symbol}}', { amount: total, symbol: unit })
          }
        >
          <AssetAmount token={token} align='start' />
        </View>
        {isSpread && (
          <PressableFeedback
            onPress={() => setIsOpen(!isOpen)}
            hitSlop={4}
            accessibilityRole='button'
            accessibilityState={{ expanded: isOpen }}
            accessibilityHint={t('Shows how much is on each network')}
            className='bg-default/60 h-9 flex-row items-center gap-1.5 rounded-full px-3'
          >
            {places.some(({ state }) => state === 'failed') && (
              <UiLucideIcon
                as={TriangleAlertIcon}
                size={14}
                className='text-warning'
                accessibilityLabel={t("Couldn't sync")}
              />
            )}
            <UiText variant='label-medium' className='text-foreground'>
              {t('{{count}} network', { count: places.length })}
            </UiText>
            <UiLucideIcon
              as={isOpen ? ChevronUpIcon : ChevronDownIcon}
              size={16}
              className='text-muted'
            />
          </PressableFeedback>
        )}
      </View>
      {(isSpread || showsLightning) && (
        <View className='gap-2'>
          {isSpread && (
            <UnfoldingBars
              token={token}
              places={places}
              whole={whole}
              isOpen={isOpen}
              hasGroove={showsLightning}
              onNetworkPress={({ assetId }) => setSheet({ kind: 'network', assetId })}
              onRestPress={() => setSheet({ kind: 'networks' })}
            />
          )}
          {!isSpread && <SplitGroove token={token} />}
          {showsLightning && (
            <SplitLegend token={token} onNodePress={() => setSheet({ kind: 'node' })} />
          )}
        </View>
      )}
      {(() => {
        if (sheet === null) return null

        switch (sheet.kind) {
          case 'network': {
            const place = token.places.find(({ assetId }) => assetId === sheet.assetId)

            return (
              place && (
                <NetworkSheet
                  token={token}
                  place={place}
                  onTurnOnLightning={onTurnOnLightning}
                  onClosed={close}
                />
              )
            )
          }
          case 'networks':
            return (
              <NetworksSheet
                token={token}
                places={places}
                whole={whole}
                onTurnOnLightning={onTurnOnLightning}
                onClosed={close}
              />
            )
          case 'node':
            if (!firstNode) return null
            if (otherNodes.length > 0) {
              return <NodesSheet token={token} places={lightningPlaces} onClosed={close} />
            }

            return <NodeSheet place={firstNode} namesNetwork={isSpread} onClosed={close} />
        }
      })()}
    </View>
  )
}
