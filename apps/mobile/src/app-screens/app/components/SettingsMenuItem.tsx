import { cva, type VariantProps } from 'class-variance-authority'
import { ChevronLeftIcon, ChevronRightIcon, LucideIcon } from 'lucide-react-native'
import { ReactNode } from 'react'
import { TouchableOpacity, TouchableOpacityProps, View } from 'react-native'

import { isRTL } from '@/core'
import { cn } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

// The icon's tint comes from the theme, so it follows light and dark themes.
const iconBoxVariants = cva('size-9 items-center justify-center rounded-xl', {
  variants: {
    tone: {
      accent: 'bg-accent-soft',
      success: 'bg-success-soft',
      warning: 'bg-warning-soft',
      danger: 'bg-danger-soft',
      muted: 'bg-default',
    },
  },
  defaultVariants: { tone: 'muted' },
})

const iconVariants = cva('', {
  variants: {
    tone: {
      accent: 'text-accent',
      success: 'text-success',
      warning: 'text-warning',
      danger: 'text-danger',
      muted: 'text-muted',
    },
  },
  defaultVariants: { tone: 'muted' },
})

type IconTone = NonNullable<VariantProps<typeof iconVariants>['tone']>

// A row leads with either a tinted icon or its own content, such as an avatar.
type LeadingProps =
  | { icon: LucideIcon; iconTone?: IconTone; leadingContent?: never }
  | { icon?: never; iconTone?: never; leadingContent: ReactNode }

type SettingsMenuItemProps = LeadingProps & {
  title: string
  subtitle?: string
  trailingContent?: ReactNode
  variant?: 'default' | 'danger'
  showChevron?: boolean
} & Omit<TouchableOpacityProps, 'children'>

export function SettingsMenuItem({
  icon: Icon,
  iconTone,
  leadingContent,
  title,
  subtitle,
  trailingContent,
  variant = 'default',
  showChevron = true,
  className,
  ...rest
}: SettingsMenuItemProps) {
  const isDanger = variant === 'danger'

  return (
    <TouchableOpacity
      accessibilityRole='button'
      {...rest}
      className={cn(
        'flex w-full flex-row items-center gap-3 px-4 py-3.5',
        'active:bg-foreground/5',
        isDanger && 'bg-danger/5',
        className,
      )}
      activeOpacity={0.7}
    >
      {Icon && (
        <View className={iconBoxVariants({ tone: iconTone })}>
          <UiLucideIcon as={Icon} size={18} className={iconVariants({ tone: iconTone })} />
        </View>
      )}
      {leadingContent}

      {/* Text content */}
      <View className='mr-auto flex-1'>
        <UiText
          variant='body-medium'
          className={cn('text-foreground font-medium', isDanger && 'text-danger')}
        >
          {title}
        </UiText>
        {subtitle && (
          <UiText variant='caption2' className='text-muted mt-0.5'>
            {subtitle}
          </UiText>
        )}
      </View>

      {/* Trailing content */}
      {trailingContent}

      {/* Chevron */}
      {showChevron && trailingContent !== null && (
        <UiLucideIcon
          as={isRTL ? ChevronLeftIcon : ChevronRightIcon}
          className='text-muted'
          size={16}
        />
      )}
    </TouchableOpacity>
  )
}
