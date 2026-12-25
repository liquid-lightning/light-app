import { View } from 'react-native'

import {
  hasLightningPart,
  shareOf,
  tokenSplitOf,
} from '@/app-screens/app/screens/Home/asset-lightning'
import type { Token } from '@/app-screens/app/screens/Home/tokens'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'

import { Groove } from './Groove'

type Props = {
  token: Token
  /** What the groove's whole length stands for, in the token's base units: its total unless set. */
  whole?: string
}

/**
 * A token's total drawn as a groove: the wallet's part in ink, the node's in Muted, Lightning's
 * in the accent. The figures beside it say the same, so it is left out for a screen reader.
 */
export function SplitGroove({ token, whole }: Props) {
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const length = whole ?? token.total
  const split = tokenSplitOf(token)
  const { wallet, node, lightning } = split ?? { wallet: token.total, node: '0', lightning: '0' }
  // On its own the groove is about the split, which waits for the node; beside other networks'
  // it is about how much, which the wallet knows.
  const isUnread = split === null && whole === undefined && hasLightningPart(token.lead)

  return (
    <View accessibilityElementsHidden importantForAccessibility='no-hide-descendants'>
      <Groove
        segments={
          // Hidden amounts hide the split too: the groove stays empty.
          isHidden || isUnread
            ? []
            : [
                { share: shareOf(wallet, length), className: 'bg-foreground/80' },
                { share: shareOf(node, length), className: 'bg-muted/55' },
                { share: shareOf(lightning, length), className: 'bg-accent' },
              ]
        }
      />
    </View>
  )
}
