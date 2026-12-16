import { cva, type VariantProps } from 'class-variance-authority'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'

import { cn } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

const badgeVariants = cva('', {
  variants: {
    tone: {
      accent: 'bg-accent/10',
      danger: 'bg-danger/10',
    },
    size: {
      sm: 'rounded-xl p-3',
      md: 'rounded-2xl p-4',
      lg: 'rounded-3xl p-5',
      xl: 'rounded-3xl p-5',
    },
  },
  defaultVariants: {
    tone: 'accent',
    size: 'lg',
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

const ICON_SIZES = { sm: 22, md: 28, lg: 40, xl: 56 } as const

type Props = VariantProps<typeof badgeVariants> & {
  icon: LucideIcon
  className?: string
}

/** An icon on a tinted rounded square: heading a message (`lg`, `xl`) or a list entry (`sm`). */
export function UiIconBadge({ icon, tone, size = 'lg', className }: Props) {
  return (
    <View className={cn(badgeVariants({ tone, size }), className)}>
      <UiLucideIcon as={icon} className={iconVariants({ tone })} size={ICON_SIZES[size ?? 'lg']} />
    </View>
  )
}
