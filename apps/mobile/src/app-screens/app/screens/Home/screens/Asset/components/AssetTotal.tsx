import type { Holding } from '@repo/wallet-core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { shareOf, splitOf } from '@/app-screens/app/screens/Home/asset-lightning'
import { trustOf } from '@/app-screens/app/screens/Home/asset-trust'
import { HoldingSplitLegend } from '@/app-screens/app/screens/Home/components/HoldingSplitLegend'
import { useFormatAmount } from '@/app-screens/app/screens/Home/hooks/use-format-amount'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { UiText } from '@/ui/UiText'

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
  const { format, unitOf } = useFormatAmount()
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const [isNodeOpen, setIsNodeOpen] = useState(false)
  const split = splitOf(holding)
  const total = format(holding.total, holding)
  // Nothing tells its decimals, and the title above already has its ID.
  const unit = trustOf(holding) === 'unlisted' ? t('raw units') : unitOf(holding)

  return (
    <View className='gap-3'>
      <View
        accessible
        accessibilityLabel={
          isHidden
            ? t('{{symbol}}, amount hidden', { symbol: holding.symbol })
            : t('{{amount}} {{symbol}}', { amount: total, symbol: unit })
        }
        className='flex-row items-baseline gap-1.5'
      >
        <UiText
          variant='amount-display'
          className='shrink tabular-nums'
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {total}
        </UiText>
        <UiText variant='title-medium' className='text-muted font-normal'>
          {unit}
        </UiText>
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
