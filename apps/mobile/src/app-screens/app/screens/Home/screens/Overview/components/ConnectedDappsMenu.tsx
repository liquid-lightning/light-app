import { Button, Chip, Menu } from 'heroui-native'
import { PlugIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import { ConnectedDappsList, useConnectedDapps } from '@/app-screens/app/components/ConnectedDapps'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'

/** The current account's connected dapps, counted on the trigger. */
export function ConnectedDappsMenu() {
  const { t } = useTranslation()
  const { scope } = useHome()
  const { dapps } = useConnectedDapps(scope.accountGroupId)
  const count = dapps?.length ?? 0
  const [isOpen, setIsOpen] = useState(false)

  return (
    <Menu isOpen={isOpen} onOpenChange={setIsOpen}>
      <Menu.Trigger asChild>
        <Button
          variant='ghost'
          size='sm'
          isIconOnly
          accessibilityLabel={t('Connected dapps')}
          accessibilityValue={count > 0 ? { text: String(count) } : undefined}
        >
          <UiLucideIcon as={PlugIcon} size={20} className='text-foreground' />
          {count > 0 && (
            <Chip size='sm' className='absolute -top-1 -right-1'>
              {String(count)}
            </Chip>
          )}
        </Button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Overlay />
        <Menu.Content presentation='popover' className='w-80'>
          <Menu.Label>{t('Connected dapps')}</Menu.Label>
          <ConnectedDappsList
            accountGroupId={scope.accountGroupId}
            onOpenDapp={() => setIsOpen(false)}
            renderState={state => <View className='min-h-48'>{state}</View>}
            renderRows={rows => <ScrollView className='max-h-80'>{rows}</ScrollView>}
          />
        </Menu.Content>
      </Menu.Portal>
    </Menu>
  )
}
