import { Spinner } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { View } from 'react-native'

import { UiDeboss } from '@/ui/UiDeboss'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

const SIZE = 44

export type StatusTone = 'accent' | 'warning' | 'danger' | 'muted'

const TONE_TEXT = {
  accent: 'text-accent',
  warning: 'text-warning',
  danger: 'text-danger',
  muted: 'text-muted',
} satisfies Record<StatusTone, string>

type Props = {
  tone: StatusTone
  /** The state's name, under the key. */
  label: string
  /** A working channel: the zap is filled. */
  isFilled?: boolean
  /** A state on its way somewhere: a spinner instead of the zap. */
  isChanging?: boolean
}

/**
 * Lightning's state as a key pressed into the card, the biometric key's press scaled down, with
 * its name under it. The card around it carries it for screen readers.
 */
export function StatusKey({ tone, label, isFilled = false, isChanging = false }: Props) {
  return (
    <View
      className='items-center gap-1'
      style={{ width: SIZE + 24 }}
      importantForAccessibility='no-hide-descendants'
      accessibilityElementsHidden
    >
      <UiDeboss
        depth='medium'
        on='raised'
        className='items-center justify-center'
        style={{ width: SIZE, height: SIZE }}
      >
        {(() => {
          if (isChanging) {
            return <Spinner size='sm' color={tone === 'warning' ? 'warning' : 'default'} />
          }

          return (
            <UiLucideIcon
              as={ZapIcon}
              size={22}
              className={TONE_TEXT[tone]}
              fill={isFilled ? 'currentColor' : 'none'}
            />
          )
        })()}
      </UiDeboss>
      <UiText variant='label-small' className={TONE_TEXT[tone]} numberOfLines={1}>
        {label}
      </UiText>
    </View>
  )
}
