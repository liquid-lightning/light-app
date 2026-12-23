import { Chip } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import Animated from 'react-native-reanimated'

import { ENTRY_TRANSITION, entryTransitionTag } from '@/app-screens/app/screens/Home/entry-mark'
import { MoneyHead, MoneyMark } from '@/common/MoneyHead'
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
    <MoneyHead
      mark={
        <Animated.View
          sharedTransitionTag={entryTransitionTag(txid)}
          sharedTransitionStyle={ENTRY_TRANSITION}
        >
          <MoneyMark icon={icon} />
        </Animated.View>
      }
      label={title}
      amount={amount}
    >
      <Chip size='sm' variant='soft' color={status.color}>
        {status.label}
      </Chip>
      <UiText variant='body-small' className='text-muted'>
        {date}
      </UiText>
    </MoneyHead>
  )
}
