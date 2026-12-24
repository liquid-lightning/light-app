import type { Holding } from '@repo/wallet-core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { shareOf, splitOf } from '@/app-screens/app/screens/Home/asset-lightning'
import { AssetAmount } from '@/app-screens/app/screens/Home/components/AssetAmount'
import { HoldingSplitLegend } from '@/app-screens/app/screens/Home/components/HoldingSplitLegend'
import { useAssetTotal } from '@/app-screens/app/screens/Home/hooks/use-asset-total'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'

import { Groove } from './Groove'
import { NodeSheet } from './NodeSheet'

type Props = {
  /** The network the asset is on, with the account. */
  scopedChain: ScopedChain
  holding: Holding
  /** Whether Lightning takes part in the asset: the total splits into its three places. */
  showsLightning: boolean
}

/**
 * The asset's total in display numerals, then, once Lightning takes part in it, the groove of
 * its split (the wallet's part in ink, the node's in Muted, Lightning's in the accent) and the
 * three parts named under it, as Home's gauge names them. "On node" opens what the node holds.
 */
export function AssetTotal({ scopedChain, holding, showsLightning }: Props) {
  const { t } = useTranslation()
  const { total, unit } = useAssetTotal(holding)
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const [isNodeOpen, setIsNodeOpen] = useState(false)
  const split = splitOf(holding)

  return (
    <View className='gap-3'>
      <View
        accessible
        accessibilityLabel={
          isHidden
            ? t('{{symbol}}, amount hidden', { symbol: holding.symbol })
            : t('{{amount}} {{symbol}}', { amount: total, symbol: unit })
        }
      >
        <AssetAmount holding={holding} align='start' />
      </View>
      {showsLightning && (
        <View className='gap-2'>
          {/* The legend under it reads the split. */}
          <View accessibilityElementsHidden importantForAccessibility='no-hide-descendants'>
            <Groove
              segments={
                // Hidden amounts hide the split too: the groove stays empty.
                isHidden || !split
                  ? []
                  : [
                      {
                        share: shareOf(split.wallet, holding.total),
                        className: 'bg-foreground/80',
                      },
                      { share: shareOf(split.node, holding.total), className: 'bg-muted/55' },
                      { share: shareOf(split.lightning, holding.total), className: 'bg-accent' },
                    ]
              }
            />
          </View>
          <HoldingSplitLegend holding={holding} onNodePress={() => setIsNodeOpen(true)} />
          <NodeSheet
            isOpen={isNodeOpen}
            onOpenChange={setIsNodeOpen}
            scopedChain={scopedChain}
            holding={holding}
          />
        </View>
      )}
    </View>
  )
}
