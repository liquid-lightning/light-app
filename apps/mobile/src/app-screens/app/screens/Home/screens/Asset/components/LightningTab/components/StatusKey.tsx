import { LightningMark } from '@/app-screens/app/screens/Home/components/LightningMark'
import type { LightningTone } from '@/app-screens/app/screens/Home/hooks/use-lightning-state'
import { UiDeboss } from '@/ui/UiDeboss'

type Props = {
  tone: LightningTone
  /** A working channel: the zap is filled. */
  isFilled?: boolean
  /** A state on its way somewhere: a spinner instead of the zap. */
  isChanging?: boolean
}

const SIZE = 44

/**
 * Lightning's state as a key pressed into the card, the biometric key's press scaled down, in
 * the state's tone; the caller names the state beside it. The card around it carries it for
 * screen readers.
 */
export function StatusKey({ tone, isFilled = false, isChanging = false }: Props) {
  return (
    <UiDeboss
      depth='medium'
      on='raised'
      className='items-center justify-center'
      style={{ width: SIZE, height: SIZE }}
      importantForAccessibility='no-hide-descendants'
      accessibilityElementsHidden
    >
      <LightningMark state={{ tone, isFilled, isChanging }} size='medium' />
    </UiDeboss>
  )
}
