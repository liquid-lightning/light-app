import type { Holding } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { Button, SkeletonGroup } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useAssetActions } from '@/app-screens/app/screens/Home/screens/Overview/hooks/use-asset-actions'
import UiButtonForeground from '@/ui/UiButton/foreground'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiSkeleton } from '@/ui/UiSkeleton'

// A large button's height (`size='lg'`), as the foreground pill of onboarding and local auth.
const HEIGHT = 56

type Props = { holding: Holding }

/** The actions while their holding is not read yet: the capsule's shape. */
export function AssetActionsSkeleton() {
  const { t } = useTranslation()

  return (
    <UiSkeleton label={t('Syncing…')}>
      <SkeletonGroup.Item className='w-full rounded-full' style={{ height: HEIGHT }} />
    </UiSkeleton>
  )
}

/**
 * The selected holding's Send and Receive as one ink capsule split in two: two foreground buttons
 * side by side in one pill, so it inverts with the theme (ink by day, white at night). Its
 * Lightning moves live on its Lightning page.
 */
export function AssetActions({ holding }: Props) {
  const actionsOf = useAssetActions()
  const primary = actionsOf(holding).filter(action => action.isPrimary)

  return (
    // The capsule's outline: the buttons fill it edge to edge, a hairline between them.
    <View
      className='bg-foreground flex-row items-center overflow-hidden rounded-full'
      style={{ borderCurve: 'continuous' }}
    >
      {primary.map((action, index) => (
        <Fragment key={action.id}>
          {index > 0 && <View className='bg-background/25 h-6 w-px' />}
          <Link href={action.href} asChild>
            <UiButtonForeground size='lg' className='flex-1 rounded-none'>
              <UiLucideIcon as={action.icon} size={18} className='text-background' />
              <Button.Label className='text-background' numberOfLines={1}>
                {action.label}
              </Button.Label>
            </UiButtonForeground>
          </Link>
        </Fragment>
      ))}
    </View>
  )
}
