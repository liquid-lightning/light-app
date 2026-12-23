import { Spinner } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import UiLinkButtonAccent from '@/ui/UiLinkButton/accent'
import { UiText } from '@/ui/UiText'

type Props = {
  /** What the amount comes out of: "In wallet". */
  label: string
  /** The most that can move, as shown. */
  amount: string
  /** Fills the amount with it; absent when there is nothing to take. */
  onMax?: () => void
  /** The most is being worked out. */
  isMaxPending?: boolean
  isDisabled: boolean
}

/** What an amount can come out of, on the amount's line, and Max. */
export function AvailableAmount({ label, amount, onMax, isMaxPending = false, isDisabled }: Props) {
  const { t } = useTranslation()

  return (
    <View className='flex-row items-center gap-1'>
      <UiText variant='body-small' className='text-muted shrink' numberOfLines={1}>
        {label}{' '}
        <UiText variant='body-small' className='text-foreground font-medium'>
          {amount}
        </UiText>
        {onMax && ' ·'}
      </UiText>
      {(() => {
        if (isMaxPending) return <Spinner size='sm' className='size-3.5' />
        if (!onMax) return null

        return (
          <UiLinkButtonAccent size='sm' hitSlop={12} isDisabled={isDisabled} onPress={onMax}>
            {t('Max')}
          </UiLinkButtonAccent>
        )
      })()}
    </View>
  )
}
