import { cva, type VariantProps } from 'class-variance-authority'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'

import { cn } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

const badgeVariants = cva('rounded-3xl p-5', {
  variants: {
    tone: {
      accent: 'bg-accent/10',
      danger: 'bg-danger/10',
    },
  },
  defaultVariants: {
    tone: 'accent',
  },
})

const iconVariants = cva('', {
  variants: {
    tone: {
      accent: 'text-accent',
      danger: 'text-danger',
    },
  },
  defaultVariants: {
    tone: 'accent',
  },
})

type Props = VariantProps<typeof badgeVariants> & {
  icon: LucideIcon
  size?: number
  className?: string
}

/** A large icon on a tinted rounded square, heading a full-screen message. */
export function UiIconBadge({ icon, tone, size = 40, className }: Props) {
  return (
    <View className={cn(badgeVariants({ tone }), className)}>
      <UiLucideIcon as={icon} className={iconVariants({ tone })} size={size} />
    </View>
  )
}
