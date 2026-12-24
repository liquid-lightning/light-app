import type { LucideIcon } from 'lucide-react-native'

import { cn } from '@/theme/utils'
import { UiDeboss } from '@/ui/UiDeboss'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

// A larger circle is pressed deeper (The Deboss Rule).
const SIZES = {
  sm: { depth: 'shallow', circle: 'size-8', icon: 16 },
  md: { depth: 'medium', circle: 'size-10', icon: 20 },
} as const

const TONES = {
  foreground: 'text-foreground',
  accent: 'text-accent',
  muted: 'text-muted',
  danger: 'text-danger',
} as const

type Props = {
  icon: LucideIcon
  size?: keyof typeof SIZES
  /** Foreground unless set. */
  tone?: keyof typeof TONES
  /** The icon as a solid shape: what it stands for has a state, which its tone tells. */
  isFilled?: boolean
}

/** An icon in a circle pressed into a raised surface: heads a list row or a sheet. */
export function UiDebossIcon({ icon, size = 'md', tone = 'foreground', isFilled = false }: Props) {
  const { depth, circle, icon: iconSize } = SIZES[size]

  return (
    <UiDeboss depth={depth} on='raised' className={cn('items-center justify-center', circle)}>
      <UiLucideIcon
        as={icon}
        size={iconSize}
        className={TONES[tone]}
        fill={isFilled ? 'currentColor' : 'none'}
      />
    </UiDeboss>
  )
}
