import { Button, Chip, ListGroup, Popover, ScrollShadow, useThemeColor } from 'heroui-native'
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
  // The shadow fades into the popover's own background, not the page's.
  const overlayColor = useThemeColor('overlay')

  return (
    <Popover isOpen={isOpen} onOpenChange={setIsOpen}>
      <Popover.Trigger asChild>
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
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Overlay />
        <Popover.Content presentation='popover' width={320} className='gap-2'>
          <Popover.Title>{t('Connected dapps')}</Popover.Title>
          <ConnectedDappsList
            accountGroupId={scope.accountGroupId}
            onOpenDapp={() => setIsOpen(false)}
            renderState={state => <View className='min-h-48'>{state}</View>}
            renderRows={rows => (
              <ScrollShadow color={overlayColor}>
                <ScrollView className='max-h-80'>
                  <ListGroup variant='transparent'>{rows}</ListGroup>
                </ScrollView>
              </ScrollShadow>
            )}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover>
  )
}
