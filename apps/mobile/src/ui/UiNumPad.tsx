import { Button } from 'heroui-native'
import { Trash2Icon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View, type ViewProps } from 'react-native'

import { cn } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

const DIGIT_ROWS: string[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
]

// Every key takes a third of its row. A flex item never shrinks below its own
// padding, so a key keeping the button's inline padding would outgrow the
// unpadded slot left of zero and push the last row off the columns.
const KEY_CLASS_NAME = 'h-[75] flex-1 rounded-xl px-0'

type Props = ViewProps & {
  value: string
  onValueChange: (value: string) => void
  /** The delete key's name for screen readers. */
  deleteLabel: string
  /** The key left of zero, such as a biometric key; empty when absent. */
  extra?: ReactNode
}

/** A number pad entering digits into `value`, with a delete key. */
export default function UiNumPad({
  value,
  onValueChange,
  deleteLabel,
  extra,
  className,
  ...rest
}: Props) {
  return (
    <View {...rest} className={cn('w-full gap-4', className)}>
      {DIGIT_ROWS.map(row => (
        <View key={row.join('')} className='w-full flex-row gap-10'>
          {row.map(digit => (
            <DigitKey key={digit} digit={digit} onPress={() => onValueChange(value + digit)} />
          ))}
        </View>
      ))}
      <View className='w-full flex-row gap-10'>
        <View className='h-[75] flex-1 items-center justify-center'>{extra}</View>
        <DigitKey digit='0' onPress={() => onValueChange(`${value}0`)} />
        <Button
          variant='ghost'
          accessibilityLabel={deleteLabel}
          onPress={() => onValueChange(value.slice(0, -1))}
          className={KEY_CLASS_NAME}
        >
          <UiLucideIcon as={Trash2Icon} size={20} className='text-foreground' />
        </Button>
      </View>
    </View>
  )
}

function DigitKey({ digit, onPress }: { digit: string; onPress: () => void }) {
  return (
    <Button variant='ghost' onPress={onPress} className={KEY_CLASS_NAME}>
      <UiText variant='title-large'>{digit}</UiText>
    </Button>
  )
}
