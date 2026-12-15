import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { Button, Spinner, Tabs } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'

import { walletQueries } from '@/api/modules/wallet'
import { AddressPanel } from '@/app-screens/app/screens/Home/components/AddressPanel'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { useLightning } from '@/common/Lightning/use-lightning'
import { useAppPaddings } from '@/theme/utils'
import { UiEmpty, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'
import { UiText } from '@/ui/UiText'

import { LightningPanel } from './components/LightningPanel'

/**
 * The selected account's addresses to receive on, confidential and explicit,
 * and with Lightning on, a Lightning invoice. `rail=lightning` opens on the
 * invoice, and `asset` preselects what it asks for (light-app's "Create
 * invoice" on a Lightning card, `MainTab.kt:331,398`).
 */
export default function Receive() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { rail, asset } = useLocalSearchParams<{ rail?: string; asset?: string }>()
  const { accountGroup, chain, scope } = useHome()
  const receiveAddress = useQuery(walletQueries.receiveAddress(scope))
  const isLightningOn = useLightning(scope).isEnabled
  // The tab's value: 'confidential', 'explicit' or 'lightning'.
  const [kind, setKind] = useState(rail === 'lightning' ? 'lightning' : 'confidential')
  // Lightning turned off under the open tab falls back to the first one.
  const shownKind = kind === 'lightning' && !isLightningOn ? 'confidential' : kind

  const { data } = receiveAddress

  if (!data && receiveAddress.isPending) {
    return (
      <View className='bg-background flex-1 items-center justify-center'>
        <Spinner size='lg' accessibilityLabel={t('Loading the receive address')} />
      </View>
    )
  }

  if (!data) {
    return (
      <View className='bg-background flex-1' style={{ paddingHorizontal: appPaddings.left }}>
        <UiEmpty>
          <UiEmptyHeader>
            <UiEmptyTitle>{t("Couldn't derive a receive address. Try again.")}</UiEmptyTitle>
          </UiEmptyHeader>
          <Button onPress={() => void receiveAddress.refetch()}>{t('Try again')}</Button>
        </UiEmpty>
      </View>
    )
  }

  return (
    <View className='bg-background flex-1'>
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps='handled'
        contentInsetAdjustmentBehavior='automatic'
        style={{ flex: 1 }}
        contentContainerStyle={{
          gap: 24,
          paddingVertical: 16,
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
        }}
      >
        <UiText variant='body-medium' className='text-muted'>
          {t('Account: {{account}} • {{network}}', {
            account: accountGroup.name,
            network: chain.name,
          })}
        </UiText>

        <Tabs value={shownKind} onValueChange={setKind} className='gap-6'>
          <Tabs.List>
            <Tabs.Indicator />
            <Tabs.Trigger value='confidential'>
              <Tabs.Label>{t('Confidential')}</Tabs.Label>
            </Tabs.Trigger>
            <Tabs.Trigger value='explicit'>
              <Tabs.Label>{t('Explicit')}</Tabs.Label>
            </Tabs.Trigger>
            {isLightningOn && (
              <Tabs.Trigger value='lightning'>
                <Tabs.Label>{t('Lightning')}</Tabs.Label>
              </Tabs.Trigger>
            )}
          </Tabs.List>
          <Tabs.Content value='confidential'>
            <AddressPanel
              label={t('Confidential address')}
              infoLabel={t('What confidential address is for')}
              hint={t(
                'A private address. Only this wallet can see the amounts and assets sent here. Once a payment arrives, the next unused address takes its place.',
              )}
              address={data.address}
            />
          </Tabs.Content>
          <Tabs.Content value='explicit'>
            <AddressPanel
              label={t('Explicit address')}
              infoLabel={t('What explicit address is for')}
              hint={t(
                'A public address. Anyone can see the amounts and assets sent here. This address never changes.',
              )}
              address={data.explicit}
            />
          </Tabs.Content>
          {isLightningOn && (
            <Tabs.Content value='lightning'>
              <LightningPanel requestedAssetId={asset} />
            </Tabs.Content>
          )}
        </Tabs>
      </KeyboardAwareScrollView>
    </View>
  )
}
