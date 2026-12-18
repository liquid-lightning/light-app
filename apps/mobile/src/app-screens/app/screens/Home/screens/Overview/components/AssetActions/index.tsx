import type { Holding } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { Button } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useAssetActions } from '@/app-screens/app/screens/Home/screens/Overview/hooks/use-asset-actions'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiSkeleton } from '@/ui/UiSkeleton'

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
 * The selected holding's Send and Receive. Its Lightning moves (top-up, withdrawal) sit with its
 * channel in the asset's sheet.
 */
export function AssetActions({ holding }: Props) {
  const actionsOf = useAssetActions()
  const primary = actionsOf(holding).filter(action => action.isPrimary)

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
    </View>
  )
}
