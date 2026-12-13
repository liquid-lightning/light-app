import { ChevronLeftIcon, ChevronRightIcon, LucideIcon } from 'lucide-react-native'
import { ReactNode } from 'react'
import { TouchableOpacity, TouchableOpacityProps, View } from 'react-native'

import { isRTL } from '@/core'
import { cn } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

type SettingsMenuItemProps = {
  icon: LucideIcon
  iconColor?: string
  title: string
  subtitle?: string
  trailingContent?: ReactNode
  variant?: 'default' | 'danger'
  showChevron?: boolean
} & Omit<TouchableOpacityProps, 'children'>

export function SettingsMenuItem({
  icon: Icon,
  iconColor = '#888',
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
      {...rest}
      className={cn(
        'flex w-full flex-row items-center gap-3 px-4 py-3.5',
        'active:bg-foreground/5',
        isDanger && 'bg-danger/5',
        className,
      )}
      activeOpacity={0.7}
    >
      {/* Icon container with colored background */}
      <View
        className='size-9 items-center justify-center rounded-xl'
        style={{ backgroundColor: `${iconColor}18` }}
      >
        <UiLucideIcon as={Icon} size={18} color={iconColor} />
      </View>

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
