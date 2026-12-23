import { Spinner } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useCSSVariable } from 'uniwind'

import type {
  LightningState,
  LightningTone,
} from '@/app-screens/app/screens/Home/hooks/use-lightning-state'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

type Props = {
  state: Pick<LightningState, 'tone' | 'isFilled' | 'isChanging'>
  /** `small` beside a label, as the status pill; `medium` on its own, as the status key. */
  size: 'small' | 'medium'
}

const TONE_TEXT = {
  accent: 'text-accent',
  warning: 'text-warning',
  danger: 'text-danger',
  muted: 'text-muted',
} satisfies Record<LightningTone, string>

const ICON_SIZE = { small: 14, medium: 22 } satisfies Record<Props['size'], number>

const SPINNER_CLASS = { small: 'size-3.5', medium: undefined } satisfies Record<
  Props['size'],
  string | undefined
>

/**
 * Lightning's state as a mark in its tone: a spinner while it is on its way somewhere, else the
 * zap, filled for a working channel. The caller names the state beside it.
 */
export function LightningMark({ state, size }: Props) {
  const muted = String(useCSSVariable('--muted'))

  if (state.isChanging) {
    return (
      <Spinner
        size='sm'
        color={state.tone === 'warning' ? 'warning' : muted}
        className={SPINNER_CLASS[size]}
      />
    )
  }

  return (
    <UiLucideIcon
      as={ZapIcon}
      size={ICON_SIZE[size]}
      className={TONE_TEXT[state.tone]}
      fill={state.isFilled ? 'currentColor' : 'none'}
    />
  )
}
