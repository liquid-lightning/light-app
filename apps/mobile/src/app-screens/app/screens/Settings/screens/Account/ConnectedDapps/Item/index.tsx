import {
  type AccountGroupRecord,
  type ConnectedDappView,
  WALLET_METHOD_PRESENTATION,
} from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router'
import { Button, Chip, Spinner, Switch } from 'heroui-native'
import { EyeIcon, PenLineIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import { walletMutations, walletQueries } from '@/api/modules/wallet'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import { SettingsMenuItem } from '@/app-screens/app/screens/Settings/components/SettingsMenuItem'
import { useDisconnectDapp } from '@/app-screens/app/screens/Settings/screens/Account/ConnectedDapps/hooks/use-disconnect-dapp'
import { useWalletMethodPresentation } from '@/common/use-wallet-method-presentation'
import { emitter } from '@/core'
import { useAppPaddings } from '@/theme/utils'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'
import { UiText } from '@/ui/UiText'

/** One connected dapp: which methods it may call without approval, and its disconnect. */
export default function ConnectedDappItem() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { accountGroupId, sessionId } =
    useLocalSearchParams<'/settings/account/[accountGroupId]/connected-dapps/[sessionId]'>()
  const accounts = useQuery(walletQueries.accounts())
  const dappSessions = useQuery(walletQueries.dappSessions())

  if ((!accounts.data && accounts.isPending) || (!dappSessions.data && dappSessions.isPending)) {
    return (
      <View className='bg-background flex-1 items-center justify-center'>
        <Spinner size='lg' accessibilityLabel={t('Loading connected dapps')} />
      </View>
    )
  }

  if (!accounts.data || !dappSessions.data) {
    return (
      <View className='bg-background flex-1' style={{ paddingHorizontal: appPaddings.left }}>
        <UiEmpty>
          <UiEmptyHeader>
            <UiEmptyTitle>{t('Couldn’t load connected dapps')}</UiEmptyTitle>
            <UiEmptyDescription>{t('Try again in a moment.')}</UiEmptyDescription>
          </UiEmptyHeader>
          <Button
            onPress={() => {
              void accounts.refetch()
              void dappSessions.refetch()
            }}
          >
            {t('Try again')}
          </Button>
        </UiEmpty>
      </View>
    )
  }

  // The ids come from the URL, so they may name no account or dapp, or one just removed.
  const group = accounts.data.accountGroups.find(candidate => candidate.id === accountGroupId)

  if (!group) return <Redirect href='/settings' />

  return <ConnectedDappItemContent group={group} dapps={dappSessions.data} sessionId={sessionId} />
}

type ContentProps = {
  group: AccountGroupRecord
  dapps: ConnectedDappView[]
  sessionId: string
}

function ConnectedDappItemContent({ group, dapps, sessionId }: ContentProps) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { disconnect, disconnectingId, disconnectedId } = useDisconnectDapp(group.id)

  const dapp = dapps.find(
    candidate => candidate.sessionId === sessionId && candidate.accountGroupIds.includes(group.id),
  )

  if (!dapp) {
    // Disconnecting from this page goes back once it settles.
    if (disconnectingId === sessionId || disconnectedId === sessionId) return null

    return (
      <Redirect
        href={{
          pathname: '/settings/account/[accountGroupId]/connected-dapps',
          params: { accountGroupId: group.id },
        }}
      />
    )
  }

  const isDisconnecting = disconnectingId === dapp.sessionId

  return (
    <>
      <Stack.Screen options={{ title: dapp.label }} />

      <ScrollView
        className='bg-background flex-1'
        contentInsetAdjustmentBehavior='automatic'
        contentContainerClassName='py-4'
        contentContainerStyle={{ paddingHorizontal: appPaddings.left }}
      >
        <View className='mb-8 items-center gap-1'>
          <UiAvatarInitial size='lg' name={dapp.label} className='mb-2' />
          <UiText variant='title-large' className='text-foreground text-center' numberOfLines={1}>
            {dapp.label}
          </UiText>
          <UiText variant='caption2' className='text-muted text-center' numberOfLines={1}>
            {`${dapp.url} · ${group.name}`}
          </UiText>
        </View>

        <MethodPolicy dapp={dapp} />

        <Button
          variant='danger'
          accessibilityLabel={t('Disconnect {{host}}', { host: dapp.label })}
          isDisabled={isDisconnecting}
          onPress={() => disconnect(dapp.sessionId, () => router.back())}
        >
          {isDisconnecting ? t('Disconnecting…') : t('Disconnect')}
        </Button>
      </ScrollView>
    </>
  )
}

function MethodPolicy({ dapp }: { dapp: ConnectedDappView }) {
  const { t } = useTranslation()
  const setPolicy = useMutation(walletMutations.setDappSessionPolicy())

  const presentMethod = useWalletMethodPresentation()

  const settingMethod = setPolicy.isPending
    ? (Object.keys(setPolicy.variables.methods)[0] ?? null)
    : null

  const surface = new Set(dapp.methods)
  const reads = WALLET_METHOD_PRESENTATION.filter(
    method => method.preApprovable && surface.has(method.id),
  )
  const writes = WALLET_METHOD_PRESENTATION.filter(
    method => !method.preApprovable && surface.has(method.id),
  )

  const setAllowed = (method: string, allowed: boolean) => {
    setPolicy.mutate(
      { sessionId: dapp.sessionId, methods: { [method]: allowed } },
      {
        onError: () => {
          void emitter.emit('error', { message: t("Couldn't change the permission. Try again.") })
        },
      },
    )
  }

  return (
    <>
      {reads.length > 0 && (
        <SettingsGroup title={t('Allowed without approval')}>
          <PolicyHint>
            {t(
              'The dapp reads these without opening a confirmation. Switch one off to approve each request.',
            )}
          </PolicyHint>
          {reads.map(method => {
            const isAllowed = dapp.methodPolicy[method.id] === true
            const isSetting = settingMethod === method.id
            // A method the app has no copy for shows its id, untranslated.
            const copy = presentMethod(method.id)
            const label = copy?.label ?? method.id

            return (
              <SettingsMenuItem
                key={method.id}
                icon={EyeIcon}
                iconTone='accent'
                title={label}
                subtitle={copy?.description}
                showChevron={false}
                accessibilityRole='switch'
                accessibilityLabel={t('Allow {{method}} without approval', { method: label })}
                accessibilityState={{ checked: isAllowed, disabled: isSetting }}
                disabled={isSetting}
                onPress={() => setAllowed(method.id, !isAllowed)}
                trailingContent={
                  <Switch
                    isSelected={isAllowed}
                    isDisabled={isSetting}
                    onSelectedChange={selected => setAllowed(method.id, selected)}
                  />
                }
              />
            )
          })}
        </SettingsGroup>
      )}

      {writes.length > 0 && (
        <SettingsGroup title={t('Needs approval')}>
          <PolicyHint>
            {t('Every request opens a confirmation. These can never be allowed in advance.')}
          </PolicyHint>
          {writes.map(method => {
            const copy = presentMethod(method.id)

            return (
              <SettingsMenuItem
                key={method.id}
                icon={PenLineIcon}
                iconTone='warning'
                title={copy?.label ?? method.id}
                subtitle={copy?.description}
                showChevron={false}
                accessibilityRole='text'
                disabled
                trailingContent={<Chip size='sm'>{t('Each time')}</Chip>}
              />
            )
          })}
        </SettingsGroup>
      )}
    </>
  )
}

function PolicyHint({ children }: { children: string }) {
  return (
    <UiText variant='caption2' className='text-muted px-4 pt-3'>
      {children}
    </UiText>
  )
}
