import { LIQUID_CHAIN_GROUP_ID } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link, Stack } from 'expo-router'
import { Button, ListGroup, Separator } from 'heroui-native'
import { GlobeIcon, PlusIcon } from 'lucide-react-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import {
  SettingsGroupSkeleton,
  SettingsPageSkeleton,
} from '@/app-screens/app/screens/Settings/components/SettingsSkeleton'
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
            <SettingsPageSkeleton accessibilityLabel={t('Loading networks')}>
              <SettingsGroupSkeleton rows={2} leading='icon' />
            </SettingsPageSkeleton>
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
              {liquidChains.map((chain, index) => (
                <Fragment key={chain.id}>
                  {index > 0 && <Separator />}
                  <Link
                    href={{
                      pathname: '/settings/networks/[chainId]',
                      params: { chainId: chain.id },
                    }}
                    asChild
                  >
                    <ListGroup.Item>
                      <ListGroup.ItemPrefix>
                        <UiLucideIcon as={GlobeIcon} size={20} className='text-accent' />
                      </ListGroup.ItemPrefix>
                      <ListGroup.ItemContent>
                        <ListGroup.ItemTitle>{chain.name}</ListGroup.ItemTitle>
                      </ListGroup.ItemContent>
                      <ListGroup.ItemSuffix />
                    </ListGroup.Item>
                  </Link>
                </Fragment>
              ))}
            </SettingsGroup>
          </ScrollView>
        )
      })()}
    </>
  )
}
