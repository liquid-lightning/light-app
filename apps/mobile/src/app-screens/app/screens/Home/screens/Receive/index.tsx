import { useQuery } from '@tanstack/react-query'
import { Button, Spinner, Tabs } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { useAppPaddings } from '@/theme/utils'
import { UiEmpty, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'
import { UiText } from '@/ui/UiText'

import { AddressPanel } from './components/AddressPanel'

/** The selected account's addresses to receive on, confidential and explicit. */
export default function Receive() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { accountGroup, chain, scope } = useHome()
  const receiveAddress = useQuery(walletQueries.receiveAddress(scope))
  // The tab's value: 'confidential' or 'explicit'.
  const [kind, setKind] = useState('confidential')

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
    <ScrollView
      className='bg-background flex-1'
      contentInsetAdjustmentBehavior='automatic'
      contentContainerClassName='gap-6 py-4'
      contentContainerStyle={{ paddingHorizontal: appPaddings.left }}
    >
      <UiText variant='body-medium' className='text-muted'>
        {t('Account: {{account}} • {{network}}', {
          account: accountGroup.name,
          network: chain.name,
        })}
      </UiText>

      <Tabs value={kind} onValueChange={setKind} className='gap-6'>
        <Tabs.List>
          <Tabs.Indicator />
          <Tabs.Trigger value='confidential'>
            <Tabs.Label>{t('Confidential')}</Tabs.Label>
          </Tabs.Trigger>
          <Tabs.Trigger value='explicit'>
            <Tabs.Label>{t('Explicit')}</Tabs.Label>
          </Tabs.Trigger>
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
      </Tabs>
    </ScrollView>
  )
}
