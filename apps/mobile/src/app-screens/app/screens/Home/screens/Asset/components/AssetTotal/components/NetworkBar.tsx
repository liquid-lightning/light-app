import { PressableFeedback } from 'heroui-native'
import { ChevronRightIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useFormatAmount } from '@/app-screens/app/screens/Home/hooks/use-format-amount'
import { type Token, tokenAt, type TokenPlace } from '@/app-screens/app/screens/Home/tokens'
import { familyUi } from '@/common/chain-families'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { Groove, GROOVE_HEIGHT } from './Groove'
import { SplitGroove } from './SplitGroove'

/** The bar's height, and the room under its groove. */
export const NETWORK_BAR_HEIGHT = 56
export const NETWORK_BAR_PADDING = 8

type Props = {
  token: Token
  place: TokenPlace
  /** What the longest bar stands for, in the token's base units. */
  whole: string
  /** Opens what the token is there. */
  onPress: () => void
}

/** A network's part of a token: how much, over a groove as long as it is large. */
export function NetworkBar({ token, place, whole, onPress }: Props) {
  const { t } = useTranslation()
  const { format, unitOf } = useFormatAmount()
  const { chain } = place.scopedChain
  const issue = (() => {
    if (place.state === 'loading') return t('Syncing…')

    return place.state === 'failed' ? t("Couldn't sync. Retrying…") : null
  })()
  const part = place.state === 'held' ? tokenAt(token, place) : null
  const amount = part && format(part.total, part)

  return (
    <PressableFeedback
      onPress={onPress}
      accessibilityRole='button'
      accessibilityLabel={`${chain.name}, ${amount === null ? issue : `${amount} ${unitOf(token)}`}`}
      accessibilityHint={t('Shows the network')}
      className='justify-end gap-2'
      style={{ height: NETWORK_BAR_HEIGHT, paddingBottom: NETWORK_BAR_PADDING }}
    >
      <View className='flex-row items-center gap-2'>
        <UiLucideIcon as={familyUi(chain.family).Icon} size={16} className='text-muted' />
        <UiText variant='title-small' className='flex-1' numberOfLines={1}>
          {chain.name}
        </UiText>
        {amount === null && (
          <UiText variant='body-small' className='text-muted'>
            {issue}
          </UiText>
        )}
        {amount !== null && (
          <UiText variant='title-small' className='tabular-nums'>
            {amount}
          </UiText>
        )}
        <UiLucideIcon as={ChevronRightIcon} size={16} className='text-muted' />
      </View>
      <View style={{ height: GROOVE_HEIGHT }}>
        {part && <SplitGroove token={part} whole={whole} />}
        {!part && <Groove segments={[]} />}
      </View>
    </PressableFeedback>
  )
}
