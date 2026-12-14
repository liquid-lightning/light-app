import type { AccountGroupRecord } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, useLocalSearchParams } from 'expo-router'
import { Button, Spinner } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { ConnectedDappsList } from '@/app-screens/app/components/ConnectedDapps'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import { useAppPaddings } from '@/theme/utils'
import { UiEmpty, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

/** The dapps connected to one account; each opens its permissions. */
export default function ConnectedDappsListScreen() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { accountGroupId } =
    useLocalSearchParams<'/settings/account/[accountGroupId]/connected-dapps'>()
  const accounts = useQuery(walletQueries.accounts())

  const { data } = accounts

  if (!data && accounts.isPending) {
    return (
      <View className='bg-background flex-1 items-center justify-center'>
        <Spinner size='lg' accessibilityLabel={t('Loading the accounts')} />
      </View>
    )
  }

  if (!data) {
    return (
      <View className='bg-background flex-1' style={{ paddingHorizontal: appPaddings.left }}>
        <UiEmpty>
          <UiEmptyHeader>
            <UiEmptyTitle>{t("Couldn't load the accounts")}</UiEmptyTitle>
          </UiEmptyHeader>
          <Button onPress={() => void accounts.refetch()}>{t('Try again')}</Button>
        </UiEmpty>
      </View>
    )
  }

  // The id comes from the URL, so it may name no account, or one just removed.
  const group = data.accountGroups.find(candidate => candidate.id === accountGroupId)

  if (!group) return <Redirect href='/settings' />

  return <ConnectedDappsListContent group={group} />
}

function ConnectedDappsListContent({ group }: { group: AccountGroupRecord }) {
  const appPaddings = useAppPaddings()

  return (
    <ConnectedDappsList
      accountGroupId={group.id}
      renderState={state => (
        <View
          className='bg-background flex-1 items-center justify-center'
          style={{ paddingHorizontal: appPaddings.left }}
        >
          {state}
        </View>
      )}
      renderRows={rows => (
        <ScrollView
          className='bg-background flex-1'
          contentInsetAdjustmentBehavior='automatic'
          contentContainerClassName='py-4'
          contentContainerStyle={{ paddingHorizontal: appPaddings.left }}
        >
          <SettingsGroup title={group.name}>{rows}</SettingsGroup>
        </ScrollView>
      )}
    />
  )
}
