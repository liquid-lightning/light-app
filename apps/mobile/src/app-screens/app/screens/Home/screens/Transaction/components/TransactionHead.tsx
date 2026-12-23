import { Chip } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import Animated from 'react-native-reanimated'

import { ENTRY_TRANSITION, entryTransitionTag } from '@/app-screens/app/screens/Home/entry-mark'
import { UiDeboss } from '@/ui/UiDeboss'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

type Props = {
  txid: string
  /** The direction mark, as the transaction's row shows it. */
  icon: LucideIcon
  /** What happened, such as "Received" or a dapp's action. */
  title: string
  /** The asset's change: its number and, muted beside it, its unit. */
  amount: { value: string; unit: string }
  /** The soft status chip (The Soft Status Rule). */
  status: { label: string; color: 'success' | 'warning' }
  /** When it happened, or what it waits for. */
  date: string
}

/**
 * The transaction page's head: the row's mark grown into a pressed circle (the shared
 * transition lands here), what happened, the amount, its status and its date.
 */
export function TransactionHead({ txid, icon, title, amount, status, date }: Props) {
  return (
    <View className='items-center'>
      <Animated.View
        sharedTransitionTag={entryTransitionTag(txid)}
        sharedTransitionStyle={ENTRY_TRANSITION}
      >
        <UiDeboss depth='deep' className='size-16 items-center justify-center'>
          <UiLucideIcon as={icon} size={26} className='text-foreground' />
        </UiDeboss>
      </Animated.View>
      <UiText
        variant='body-large'
        className='text-muted mt-3.5 text-center'
        numberOfLines={2}
        role='heading'
      >
        {title}
      </UiText>
      <View
        className='mt-1.5 flex-row items-baseline justify-center gap-1.5'
        accessible
        accessibilityLabel={`${amount.value} ${amount.unit}`}
      >
        <UiText variant='amount-display' className='shrink' numberOfLines={1} adjustsFontSizeToFit>
          {amount.value}
        </UiText>
        <UiText variant='title-medium' className='text-muted font-normal'>
          {amount.unit}
        </UiText>
      </View>
      <View className='mt-3 flex-row items-center justify-center gap-2'>
        <Chip size='sm' variant='soft' color={status.color}>
          {status.label}
        </Chip>
        <UiText variant='body-small' className='text-muted'>
          {date}
        </UiText>
      </View>
    </View>
  )
}
