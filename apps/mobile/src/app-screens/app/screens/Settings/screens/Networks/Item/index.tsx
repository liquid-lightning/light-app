import { LIQUID_CHAIN_GROUP_ID, parseLiquidChainRecord } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { Button, SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import {
  SettingsFieldSkeleton,
  SettingsPageSkeleton,
} from '@/app-screens/app/screens/Settings/components/SettingsSkeleton'
import { NetworkForm } from '@/app-screens/app/screens/Settings/screens/Networks/components/NetworkForm'
import { logger } from '@/core/logging'
import { useAppPaddings } from '@/theme/utils'
import { UiEmpty, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

const log = logger.child({ module: 'network-settings' })

/** One network's settings: edit them, or remove a custom network. */
export default function NetworkItem() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { chainId } = useLocalSearchParams<'/settings/networks/[chainId]'>()
  const chains = useQuery(walletQueries.chains())

  const { data } = chains

  if (!data && chains.isPending) {
    // The network form: its fields, then its save.
    return (
      <SettingsPageSkeleton accessibilityLabel={t('Loading networks')} className='gap-6'>
        <SettingsFieldSkeleton />
        <SettingsFieldSkeleton />
        <SettingsFieldSkeleton />
        <SettingsFieldSkeleton />
        <SkeletonGroup.Item className='h-12 w-full rounded-full' />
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

  // The id comes from the URL, so it may name no network, or one just removed. Liquid is the
  // only group with settings.
  const stored = data.chains.find(
    candidate => candidate.id === chainId && candidate.chainGroupId === LIQUID_CHAIN_GROUP_ID,
  )

  if (!stored) return <Redirect href='/settings/networks' />

  const chain = (() => {
    try {
      return parseLiquidChainRecord(stored)
    } catch (error) {
      log.error('A stored network does not match the Liquid chain model', error, {
        chainId: stored.id,
      })

      return null
    }
  })()

  return (
    <>
      <Stack.Screen options={{ title: stored.name }} />
      {(() => {
        if (!chain) {
          return (
            <View className='bg-background flex-1' style={{ paddingHorizontal: appPaddings.left }}>
              <UiEmpty>
                <UiEmptyHeader>
                  <UiEmptyTitle>{t("Couldn't read this network's settings.")}</UiEmptyTitle>
                </UiEmptyHeader>
              </UiEmpty>
            </View>
          )
        }

        // Keyed by id: a different network starts from its own record.
        return <NetworkForm key={chain.id} chain={chain} />
      })()}
    </>
  )
}
