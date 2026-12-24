import { Stack } from 'expo-router'
import { Button } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ComponentProps } from 'react'
import { Platform } from 'react-native'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

type Props = {
  /** The icon on iOS, by its SF Symbol name. */
  sfSymbol: ComponentProps<typeof Stack.Toolbar.Button>['icon']
  /** The same icon on Android. */
  icon: LucideIcon
  /** What it does, for screen readers and iOS's overflow menu. */
  label: string
  onPress: () => void
}

/**
 * A page's action on the right of the stack's header. iOS builds the item natively; Android's
 * header items need image icons the app does not ship, so there the app draws it.
 */
export function UiStackHeaderButton({ sfSymbol, icon, label, onPress }: Props) {
  if (Platform.OS === 'ios') {
    return (
      <Stack.Toolbar placement='right'>
        <Stack.Toolbar.Button icon={sfSymbol} accessibilityLabel={label} onPress={onPress}>
          {/* Shown only where iOS lists the item by name: its overflow menu. */}
          <Stack.Toolbar.Label>{label}</Stack.Toolbar.Label>
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
    )
  }

  return (
    <Stack.Toolbar placement='right' asChild>
      <Button variant='ghost' size='sm' isIconOnly accessibilityLabel={label} onPress={onPress}>
        <UiLucideIcon as={icon} size={20} className='text-foreground' />
      </Button>
    </Stack.Toolbar>
  )
}
