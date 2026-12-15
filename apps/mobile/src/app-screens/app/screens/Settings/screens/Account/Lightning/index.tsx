import type { LightningScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { Button, SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { SettingsPageSkeleton } from '@/app-screens/app/screens/Settings/components/SettingsSkeleton'
import { useLightningScope } from '@/app-screens/app/screens/Settings/hooks/use-lightning-scope'
import { useLightning } from '@/common/Lightning/use-lightning'
import { useAppPaddings } from '@/theme/utils'
import { UiEmpty, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

import { CustodyAlert } from './components/CustodyAlert'
import { EnableLightning } from './components/EnableLightning'
import { NodeStatus } from './components/NodeStatus'

/** An account's Lightning: the custody text, Enable, and the node's status once on. */
export default function AccountLightning() {
  const { t } = useTranslation()

  return (
    <>
      <Stack.Screen options={{ title: t('Lightning') }} />
      <AccountLightningPage />
    </>
  )
}

function AccountLightningPage() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { accountGroupId } = useLocalSearchParams<'/settings/account/[accountGroupId]/lightning'>()
  const accounts = useQuery(walletQueries.accounts())
  // The id comes from the URL: only an account of this wallet is trusted.
  const account = accounts.data?.accountGroups.find(group => group.id === accountGroupId)
  const scope = useLightningScope(account?.id)

  if (!accounts.data && accounts.isPending) return <Loading />

  if (!accounts.data) {
    return (
      <View className='bg-background flex-1' style={{ paddingHorizontal: appPaddings.left }}>
        <UiEmpty>
          <UiEmptyHeader>
            <UiEmptyTitle>
              {t('Something went wrong while reading the wallet. Try again.')}
            </UiEmptyTitle>
          </UiEmptyHeader>
          <Button onPress={() => void accounts.refetch()}>{t('Try again')}</Button>
        </UiEmpty>
      </View>
    )
  }

  if (!account) return <Redirect href='/settings' />

  if (!scope) return <Loading />

  return <AccountLightningContent scope={scope} />
}

/** The custody disclosure and the action under it. */
function Loading() {
  const { t } = useTranslation()

  return (
    <SettingsPageSkeleton accessibilityLabel={t('Loading')} className='gap-6'>
      <SkeletonGroup.Item className='h-64 w-full rounded-3xl' />
      <SkeletonGroup.Item className='h-12 w-full rounded-full' />
    </SettingsPageSkeleton>
  )
}

function AccountLightningContent({ scope }: { scope: LightningScope }) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const lightning = useLightning(scope)

  if (lightning.isPending) return <Loading />

  // Not knowing whether Lightning is on must not offer Enable.
  if (lightning.error) {
    return (
      <View className='bg-background flex-1' style={{ paddingHorizontal: appPaddings.left }}>
        <UiEmpty>
          <UiEmptyHeader>
            <UiEmptyTitle>{t("Couldn't load Lightning")}</UiEmptyTitle>
          </UiEmptyHeader>
          <Button onPress={lightning.retry}>{t('Try again')}</Button>
        </UiEmpty>
      </View>
    )
  }

  if (!lightning.isAvailable) {
    return (
      <View className='bg-background flex-1' style={{ paddingHorizontal: appPaddings.left }}>
        <UiEmpty>
          <UiEmptyHeader>
            <UiEmptyTitle>{t("Lightning isn't available on this network.")}</UiEmptyTitle>
          </UiEmptyHeader>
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
      {lightning.isEnabled && <NodeStatus scope={scope} />}

      <CustodyAlert />

      {!lightning.isEnabled && <EnableLightning scope={scope} />}
    </ScrollView>
  )
}
