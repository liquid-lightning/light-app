import type { Holding } from '@repo/wallet-core'
import { Link, router } from 'expo-router'
import { Button, Menu } from 'heroui-native'
import { EllipsisIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useAssetActions } from '@/app-screens/app/screens/Home/screens/Overview/components/AssetActions/hooks/use-asset-actions'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiSkeleton } from '@/ui/UiSkeleton'

// Icon buttons that fit beside the two labelled ones; past that, the last slot is "⋯".
const ICON_SLOTS = 3

type Props = { holding: Holding }

/** The actions while their holding is not read yet: Send and Receive, as wide and tall. */
export function AssetActionsSkeleton() {
  const { t } = useTranslation()

  return (
    <UiSkeleton label={t('Syncing…')} className='flex-row gap-2'>
      <UiSkeleton.Button className='flex-1' />
      <UiSkeleton.Button className='flex-1' />
    </UiSkeleton>
  )
}

/**
 * What the selected holding can do, in the core's order: Send and Receive with
 * their labels, the rest as icon buttons, and what does not fit in a "⋯" menu.
 */
export function AssetActions({ holding }: Props) {
  const { t } = useTranslation()
  const actionsOf = useAssetActions()
  const actions = actionsOf(holding)
  const primary = actions.filter(action => action.isPrimary)
  const extra = actions.filter(action => !action.isPrimary)
  const overflows = extra.length > ICON_SLOTS
  const inline = overflows ? extra.slice(0, ICON_SLOTS - 1) : extra
  const overflow = overflows ? extra.slice(ICON_SLOTS - 1) : []

  return (
    <View className='flex-row items-center gap-2'>
      {primary.map(action => (
        <Link key={action.id} href={action.href} asChild>
          <Button className='flex-1'>
            <UiLucideIcon as={action.icon} size={18} className='text-accent-foreground' />
            <Button.Label numberOfLines={1}>{action.label}</Button.Label>
          </Button>
        </Link>
      ))}
      {inline.map(action => (
        <Link key={action.id} href={action.href} asChild>
          <Button variant='secondary' isIconOnly accessibilityLabel={action.label}>
            <UiLucideIcon as={action.icon} size={20} className='text-accent-soft-foreground' />
          </Button>
        </Link>
      ))}
      {overflow.length > 0 && (
        <Menu>
          <Menu.Trigger asChild>
            <Button variant='secondary' isIconOnly accessibilityLabel={t('More actions')}>
              <UiLucideIcon as={EllipsisIcon} size={20} className='text-accent-soft-foreground' />
            </Button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Overlay />
            <Menu.Content presentation='popover'>
              {overflow.map(action => (
                <Menu.Item key={action.id} onPress={() => router.push(action.href)}>
                  <UiLucideIcon as={action.icon} size={18} className='text-foreground' />
                  <Menu.ItemTitle>{action.label}</Menu.ItemTitle>
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Portal>
        </Menu>
      )}
    </View>
  )
}
