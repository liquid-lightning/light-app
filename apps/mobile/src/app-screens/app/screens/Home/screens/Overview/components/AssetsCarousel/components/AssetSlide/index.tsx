import type { Holding } from '@repo/wallet-core'
import { Card, PressableFeedback } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { hasLightningPart } from '@/app-screens/app/screens/Home/screens/Overview/asset-lightning'
import { AssetLightningChip } from '@/app-screens/app/screens/Home/screens/Overview/components/AssetLightningChip'
import { useFormatAmount } from '@/app-screens/app/screens/Home/screens/Overview/hooks/use-format-amount'
import { isListedAsset } from '@/common/chain-families'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiText } from '@/ui/UiText'

type Props = {
  holding: Holding
  /** The network the asset is on, with the account. */
  scopedChain: ScopedChain
  onPress: () => void
}

/**
 * A holding as a token card: its symbol, name and total, then once Lightning is
 * on for the network and the node takes part in the asset, the asset's
 * Lightning in a chip. Where the money is shows in the asset's sheet.
 */
export function AssetSlide({ holding, scopedChain, onPress }: Props) {
  const { t } = useTranslation()
  const formatAmount = useFormatAmount()
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const isLightningOn = useLightning(scopedChain.scope).isEnabled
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
          {isLightningOn && hasLightningPart(holding) && (
            // As tall as the carousel keeps for it, whichever chip shows.
            <View className='h-6 flex-row items-center'>
              <AssetLightningChip scope={scopedChain.scope} assetId={holding.assetId} />
            </View>
          )}
        </Card.Body>
      </Card>
    </PressableFeedback>
  )
}
