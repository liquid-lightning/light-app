import { HOLDING_SOURCES, type Holding } from '@repo/wallet-core'
import { Card, PressableFeedback } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { showsBreakdown } from '@/app-screens/app/screens/Home/screens/Overview/components/AssetsCarousel/breakdown'
import { useFormatAmount } from '@/app-screens/app/screens/Home/screens/Overview/components/AssetsCarousel/components/AssetSlide/hooks/use-format-amount'
import { isListedAsset } from '@/common/chain-families'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiText } from '@/ui/UiText'

import { SourceLines } from './components/SourceLines'

type Props = {
  holding: Holding
  onPress: () => void
}

/**
 * A holding as a token card: its symbol, name and total, then where the money
 * is once another source than the wallet's own takes part, each source's lines
 * filling in as it reads.
 */
export function AssetSlide({ holding, onPress }: Props) {
  const { t } = useTranslation()
  const formatAmount = useFormatAmount()
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const onchain = positionOf(holding, 'onchain')
  const description = (() => {
    if (onchain && !isListedAsset(onchain.asset)) {
      return t('{{name}}, raw units', { name: holding.name })
    }

    return holding.name
  })()

  return (
    <PressableFeedback
      onPress={onPress}
      accessibilityRole='button'
      accessibilityHint={t('Opens the asset details')}
      className='flex-1'
    >
      <Card className='flex-1'>
        <Card.Header className='flex-row items-center gap-3'>
          <UiAvatarInitial size='sm' name={holding.symbol} />
          <View className='flex-1'>
            <Card.Title numberOfLines={1}>{holding.symbol}</Card.Title>
            <Card.Description numberOfLines={1}>{description}</Card.Description>
          </View>
        </Card.Header>
        <Card.Body className='gap-3 pt-3'>
          <UiText
            variant='headline-medium'
            numberOfLines={1}
            adjustsFontSizeToFit
            accessibilityLabel={isHidden ? t('Amount hidden') : undefined}
          >
            {t('{{amount}} {{symbol}}', {
              amount: formatAmount(holding.total, holding.decimals),
              symbol: holding.symbol,
            })}
          </UiText>
          {showsBreakdown(holding) && (
            <View className='gap-1'>
              {HOLDING_SOURCES.map(source => (
                <SourceLines key={source} source={source} holding={holding} />
              ))}
            </View>
          )}
        </Card.Body>
      </Card>
    </PressableFeedback>
  )
}
