import { Button } from 'heroui-native'
import { EyeIcon, EyeOffIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { hiddenAmountsStore } from '@/app-screens/app/screens/Home/hidden-amounts'
import { useFormatAmount } from '@/app-screens/app/screens/Home/hooks/use-format-amount'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

type Props = {
  label: string
  amountSats: string
  decimals: number
  /** Shown after the amount; omitted where the screen already names the asset. */
  symbol?: string
}

/** A balance with the toggle that hides every amount on Home. */
export function BalanceHeadline({ label, amountSats, decimals, symbol }: Props) {
  const { t } = useTranslation()
  const formatAmount = useFormatAmount()
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const toggle = hiddenAmountsStore.useStore(state => state.toggle)

  return (
    <View className='items-center gap-1'>
      <Button
        variant='ghost'
        size='sm'
        onPress={toggle}
        accessibilityLabel={isHidden ? t('Show balances') : t('Hide balances')}
        accessibilityState={{ selected: isHidden }}
      >
        <Button.Label>{label}</Button.Label>
        <UiLucideIcon as={isHidden ? EyeOffIcon : EyeIcon} size={16} className='text-muted' />
      </Button>
      <View className='flex-row items-baseline gap-2'>
        <UiText
          variant='display-small'
          numberOfLines={1}
          adjustsFontSizeToFit
          accessibilityLabel={isHidden ? t('Amount hidden') : undefined}
        >
          {formatAmount(amountSats, decimals)}
        </UiText>
        {symbol && (
          <UiText variant='title-medium' className='text-muted'>
            {symbol}
          </UiText>
        )}
      </View>
    </View>
  )
}
