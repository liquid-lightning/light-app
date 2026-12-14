import { LIQUID_CHAIN_GROUP_ID } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link, Stack } from 'expo-router'
import { Button, Spinner } from 'heroui-native'
import { GlobeIcon, PlusIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import { SettingsMenuItem } from '@/app-screens/app/screens/Settings/components/SettingsMenuItem'
import { useAppPaddings } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiEmpty, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

/** The Liquid networks, built-in and custom; each opens its settings. */
export default function NetworkList() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const chains = useQuery(walletQueries.chains())

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Link href='/settings/networks/add' asChild>
              <Button variant='ghost' size='sm' isIconOnly accessibilityLabel={t('Add network')}>
                <UiLucideIcon as={PlusIcon} size={20} className='text-foreground' />
              </Button>
            </Link>
          ),
        }}
      />
      {(() => {
        const { data } = chains

        if (!data && chains.isPending) {
          return (
            <View className='bg-background flex-1 items-center justify-center'>
              <Spinner size='lg' accessibilityLabel={t('Loading networks')} />
            </View>
          )
        }

        if (!data) {
          return (
            <View className='bg-background flex-1' style={{ paddingHorizontal: appPaddings.left }}>
              <UiEmpty>
                <UiEmptyHeader>
                  <UiEmptyTitle>{t("Couldn't load networks")}</UiEmptyTitle>
                </UiEmptyHeader>
                <Button onPress={() => void chains.refetch()}>{t('Try again')}</Button>
              </UiEmpty>
            </View>
          )
        }

        // Liquid is the only group today, and its built-in networks are always there.
        const liquidChains = data.chains.filter(
          chain => chain.chainGroupId === LIQUID_CHAIN_GROUP_ID,
        )

        return (
          <ScrollView
            className='bg-background flex-1'
            contentInsetAdjustmentBehavior='automatic'
            contentContainerClassName='py-4'
            contentContainerStyle={{ paddingHorizontal: appPaddings.left }}
          >
            <SettingsGroup title='Liquid'>
              {liquidChains.map(chain => (
                <Link
                  key={chain.id}
                  href={{ pathname: '/settings/networks/[chainId]', params: { chainId: chain.id } }}
                  asChild
                >
                  <SettingsMenuItem icon={GlobeIcon} iconTone='accent' title={chain.name} />
                </Link>
              ))}
            </SettingsGroup>
          </ScrollView>
        )
      })()}
    </>
  )
}
