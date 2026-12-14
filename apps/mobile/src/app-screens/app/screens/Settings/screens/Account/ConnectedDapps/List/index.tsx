import type { AccountGroupRecord, ConnectedDappView } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link, Redirect, useLocalSearchParams } from 'expo-router'
import { Button, Spinner } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import { SettingsMenuItem } from '@/app-screens/app/screens/Settings/components/SettingsMenuItem'
import { useDisconnectDapp } from '@/app-screens/app/screens/Settings/screens/Account/ConnectedDapps/hooks/use-disconnect-dapp'
import { dappHost, dappName } from '@/common/DappRequesterIdentity'
import { useAppPaddings } from '@/theme/utils'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

const DISCONNECT_ACTION = 'disconnect'

/** The dapps connected to one account; each opens its permissions. */
export default function ConnectedDappsList() {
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
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const dappSessions = useQuery(walletQueries.dappSessions())

  const { data } = dappSessions

  if (!data && dappSessions.isPending) {
    return (
      <View className='bg-background flex-1 items-center justify-center'>
        <Spinner size='lg' accessibilityLabel={t('Loading connected dapps')} />
      </View>
    )
  }

  if (!data) {
    return (
      <View className='bg-background flex-1' style={{ paddingHorizontal: appPaddings.left }}>
        <UiEmpty>
          <UiEmptyHeader>
            <UiEmptyTitle>{t('Couldn’t load connected dapps')}</UiEmptyTitle>
            <UiEmptyDescription>{t('Try again in a moment.')}</UiEmptyDescription>
          </UiEmptyHeader>
          <Button onPress={() => void dappSessions.refetch()}>{t('Try again')}</Button>
        </UiEmpty>
      </View>
    )
  }

  const dapps = data.filter(dapp => dapp.accountGroupIds.includes(group.id))

  if (dapps.length === 0) {
    return (
      <View className='bg-background flex-1' style={{ paddingHorizontal: appPaddings.left }}>
        <UiEmpty>
          <UiEmptyHeader>
            <UiEmptyTitle>{t('No connected dapps')}</UiEmptyTitle>
            <UiEmptyDescription>
              {t('Dapps you connect to this account show here.')}
            </UiEmptyDescription>
          </UiEmptyHeader>
        </UiEmpty>
      </View>
    )
  }

  return (
    <ScrollView
      className='bg-background flex-1'
      contentInsetAdjustmentBehavior='automatic'
      contentContainerClassName='py-4'
      contentContainerStyle={{ paddingHorizontal: appPaddings.left }}
    >
      <SettingsGroup title={group.name}>
        <DappRows accountGroupId={group.id} dapps={dapps} />
      </SettingsGroup>
    </ScrollView>
  )
}

function DappRows({
  accountGroupId,
  dapps,
}: {
  accountGroupId: AccountGroupRecord['id']
  dapps: ConnectedDappView[]
}) {
  const { t } = useTranslation()
  const { disconnect, disconnectingId } = useDisconnectDapp(accountGroupId)

  return dapps.map(dapp => {
    const isDisconnecting = disconnectingId === dapp.sessionId
    const name = dappName(dapp.requester, t)
    const host = dappHost(dapp.requester) ?? name
    const methodCount = new Set(
      dapp.chains.flatMap(chain => chain.methods.map(method => method.id)),
    ).size

    return (
      <Link
        key={dapp.sessionId}
        href={{
          pathname: '/settings/account/[accountGroupId]/connected-dapps/[sessionId]',
          params: { accountGroupId, sessionId: dapp.sessionId },
        }}
        asChild
      >
        <SettingsMenuItem
          leadingContent={<UiAvatarInitial size='sm' name={name} />}
          title={name}
          subtitle={`${t('{{count}} method', { count: methodCount })} · ${t('{{count}} network', { count: dapp.chains.length })}`}
          showChevron={false}
          // The nested "Disconnect" button is not reachable by a screen reader
          // inside the row, so the row offers the same action.
          accessibilityActions={[
            { name: DISCONNECT_ACTION, label: t('Disconnect {{host}}', { host }) },
          ]}
          onAccessibilityAction={event => {
            if (event.nativeEvent.actionName === DISCONNECT_ACTION) disconnect(dapp.sessionId)
          }}
          trailingContent={
            <Button
              variant='danger-soft'
              size='sm'
              accessibilityLabel={t('Disconnect {{host}}', { host })}
              isDisabled={isDisconnecting}
              onPress={() => disconnect(dapp.sessionId)}
            >
              {isDisconnecting ? t('Disconnecting…') : t('Disconnect')}
            </Button>
          }
        />
      </Link>
    )
  })
}
