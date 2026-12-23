import type { LucideIcon } from 'lucide-react-native'

import { cn } from '@/theme/utils'
import { UiDeboss } from '@/ui/UiDeboss'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

// A larger circle is pressed deeper (The Deboss Rule).
const SIZES = {
  sm: { depth: 'shallow', circle: 'size-8', icon: 16 },
  md: { depth: 'medium', circle: 'size-10', icon: 20 },
} as const

type Props = {
  icon: LucideIcon
  size?: keyof typeof SIZES
  /** Filled in the accent colour: what it stands for is on. */
  isActive?: boolean
}

/** An icon in a circle pressed into a raised surface: heads a list row or a sheet. */
export function UiDebossIcon({ icon, size = 'md', isActive = false }: Props) {
  const { depth, circle, icon: iconSize } = SIZES[size]

  return (
    <UiDeboss depth={depth} on='raised' className={cn('items-center justify-center', circle)}>
      <UiLucideIcon
        as={icon}
        size={iconSize}
        className={isActive ? 'text-accent' : 'text-foreground'}
        fill={isActive ? 'currentColor' : 'none'}
      />
    </UiDeboss>
  )
}
