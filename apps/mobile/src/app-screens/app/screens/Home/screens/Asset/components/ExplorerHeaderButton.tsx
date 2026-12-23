import { Stack } from 'expo-router'
import { Button } from 'heroui-native'
import { ExternalLinkIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Platform } from 'react-native'

import { openExplorer } from '@/common/open-explorer'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

/**
 * Opens the asset's explorer page, on the right of the header. iOS builds the item natively;
 * Android's header items need image icons the app does not ship, so there the app draws it.
 */
export function ExplorerHeaderButton({ url }: { url: string }) {
  const { t } = useTranslation()
  const label = t('View asset on explorer')

  if (Platform.OS === 'ios') {
    return (
      <Stack.Toolbar placement='right'>
        <Stack.Toolbar.Button
          icon='arrow.up.right.square'
          accessibilityLabel={label}
          onPress={() => openExplorer(url)}
        >
          {/* Shown only where iOS lists the item by name: its overflow menu. */}
          <Stack.Toolbar.Label>{label}</Stack.Toolbar.Label>
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
    )
  }

  return (
    <Stack.Toolbar placement='right' asChild>
      <Button
        variant='ghost'
        size='sm'
        isIconOnly
        accessibilityLabel={label}
        onPress={() => openExplorer(url)}
      >
        <UiLucideIcon as={ExternalLinkIcon} size={20} className='text-foreground' />
      </Button>
    </Stack.Toolbar>
  )
}
