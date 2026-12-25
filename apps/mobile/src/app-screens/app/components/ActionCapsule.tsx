import { type Href, Link } from 'expo-router'
import { Button } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import { Fragment } from 'react'
import { View } from 'react-native'

import { cn } from '@/theme/utils'
import UiButtonForeground from '@/ui/UiButton/foreground'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

export type CapsuleAction = {
  id: string
  icon: LucideIcon
  label: string
  /** Null while it can't be done: the label fades, the capsule stays one piece. */
  href: Href | null
}

/**
 * A page's two or so main actions as one ink capsule: foreground buttons side by side in one
 * pill, so it inverts with the theme (ink by day, white at night).
 */
export function ActionCapsule({ actions }: { actions: readonly CapsuleAction[] }) {
  return (
    <View
      className='bg-foreground flex-row items-center overflow-hidden rounded-full'
      style={{ borderCurve: 'continuous' }}
    >
      {actions.map((action, index) => (
        <Fragment key={action.id}>
          {index > 0 && <View className='bg-background/25 h-6 w-px' />}
          <CapsuleButton {...action} />
        </Fragment>
      ))}
    </View>
  )
}

function CapsuleButton({ icon, label, href }: CapsuleAction) {
  const dimmed = href === null && 'opacity-40'
  const parts = (
    <>
      <UiLucideIcon as={icon} size={18} className={cn('text-background', dimmed)} />
      <Button.Label numberOfLines={1} className={cn(dimmed)}>
        {label}
      </Button.Label>
    </>
  )

  if (href === null) {
    return (
      <UiButtonForeground
        size='lg'
        className='disabled:bg-foreground flex-1 rounded-none'
        isDisabled
      >
        {parts}
      </UiButtonForeground>
    )
  }

  return (
    <Link href={href} asChild>
      <UiButtonForeground size='lg' className='flex-1 rounded-none'>
        {parts}
      </UiButtonForeground>
    </Link>
  )
}
