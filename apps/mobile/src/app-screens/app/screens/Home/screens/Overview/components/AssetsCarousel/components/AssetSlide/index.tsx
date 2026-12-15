import { Card, PressableFeedback, SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { LightningCustodyLabel } from '@/app-screens/app/components/LightningCustodyLabel'
import type { HomeAsset } from '@/app-screens/app/screens/Home/hooks/use-home-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { isListedAsset } from '@/app-screens/app/screens/Home/is-listed-asset'
import { useFormatAmount } from '@/app-screens/app/screens/Home/screens/Overview/components/AssetsCarousel/components/AssetSlide/hooks/use-format-amount'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiText } from '@/ui/UiText'

type Props = {
  asset: HomeAsset
  onPress: () => void
}

/**
 * An asset as a token card: its symbol, name and total, then where the money
 * is. The Lightning part shows only once the account enabled Lightning, and
 * fills in when the node answers.
 */
export function AssetSlide({ asset, onPress }: Props) {
  const { t } = useTranslation()
  const formatAmount = useFormatAmount()
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const { onChain } = asset

  return (
    <PressableFeedback
      onPress={onPress}
      accessibilityRole='button'
      accessibilityHint={t('Opens the asset details')}
      className='flex-1'
    >
      <Card className='flex-1'>
        <Card.Header className='flex-row items-center gap-3'>
          <UiAvatarInitial size='sm' name={asset.symbol} />
          <View className='flex-1'>
            <Card.Title numberOfLines={1}>{asset.symbol}</Card.Title>
            <Card.Description numberOfLines={1}>
              {onChain && !isListedAsset(onChain)
                ? t('{{name}}, raw units', { name: asset.name })
                : asset.name}
            </Card.Description>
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
              amount: formatAmount(asset.total, asset.decimals),
              symbol: asset.symbol,
            })}
          </UiText>
          {asset.lightning && (
            <View className='gap-1'>
              <AmountLine
                label={t('On-chain')}
                value={t('{{amount}} {{symbol}}', {
                  amount: formatAmount(onChain?.amountSats ?? '0', asset.decimals),
                  symbol: asset.symbol,
                })}
              />
              <LightningLines lightning={asset.lightning} />
            </View>
          )}
        </Card.Body>
      </Card>
    </PressableFeedback>
  )
}

function LightningLines({ lightning }: { lightning: NonNullable<HomeAsset['lightning']> }) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()

  if (lightning.state === 'loading') {
    return (
      <SkeletonGroup className='gap-1' accessibilityLabel={t('Loading your Lightning balances')}>
        <SkeletonGroup.Item className='h-4 rounded-md' />
        <SkeletonGroup.Item className='h-4 w-2/3 rounded-md' />
      </SkeletonGroup>
    )
  }

  if (lightning.state === 'error') {
    return (
      <UiText variant='body-small' className='text-muted'>
        {t("Couldn't load your Lightning balances.")}
      </UiText>
    )
  }

  const { balance, totalMsat, custody } = lightning

  return (
    <>
      <AmountLine label={t('Lightning')} value={format(totalMsat, balance.asset)} />
      <UiText variant='body-small' className='text-muted' numberOfLines={1}>
        {t('Can send {{send}} · Can receive {{receive}}', {
          send: format(balance.canSend, balance.asset),
          receive: format(balance.canReceive, balance.asset),
        })}
      </UiText>
      <LightningCustodyLabel custody={custody} />
    </>
  )
}

function AmountLine({ label, value }: { label: string; value: string }) {
  return (
    <View className='flex-row items-baseline justify-between gap-2'>
      <UiText variant='body-small' className='text-muted'>
        {label}
      </UiText>
      <UiText variant='body-small' numberOfLines={1} className='shrink'>
        {value}
      </UiText>
    </View>
  )
}
