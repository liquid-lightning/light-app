import type { AccountGroupRecord, AccountsState } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link, Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { Button, Spinner } from 'heroui-native'
import { KeyRoundIcon, PencilIcon, PlugIcon, Trash2Icon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { RenameAccountDialog } from '@/app-screens/app/components/RenameAccountDialog'
import { SettingsMenuItem } from '@/app-screens/app/components/SettingsMenuItem'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import { listWallets } from '@/app-screens/app/screens/Settings/wallets'
import { useAppPaddings } from '@/theme/utils'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiEmpty, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'
import { UiText } from '@/ui/UiText'

import { LightningMenuItem } from './components/LightningMenuItem'
import { RemoveAccountDialog } from './components/RemoveAccountDialog'

type OpenDialog = 'rename' | 'remove' | null

/** One account's settings: its name, its connections and its removal. */
export default function AccountOverview() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { accountGroupId } = useLocalSearchParams<'/settings/account/[accountGroupId]'>()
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

  return <AccountOverviewContent group={group} accounts={data} />
}

type ContentProps = {
  group: AccountGroupRecord
  accounts: AccountsState
}

function AccountOverviewContent({ group, accounts }: ContentProps) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null)

  // A recovery phrase keeps at least one account.
  const canRemoveAccount = accounts.accountGroups.some(
    other => other.id !== group.id && other.walletId === group.walletId,
  )
  const walletNumber =
    listWallets(accounts).findIndex(wallet => wallet.walletId === group.walletId) + 1

  const dialogChange = (dialog: Exclude<OpenDialog, null>) => (isOpen: boolean) =>
    setOpenDialog(isOpen ? dialog : null)

  return (
    <>
      <Stack.Screen options={{ title: group.name }} />

      <ScrollView
        className='bg-background flex-1'
        contentInsetAdjustmentBehavior='automatic'
        contentContainerClassName='py-4'
        contentContainerStyle={{ paddingHorizontal: appPaddings.left }}
      >
        <View className='mb-8 items-center gap-3'>
          <UiAvatarInitial size='lg' name={group.name} />
          <UiText variant='title-large' className='text-foreground text-center'>
            {group.name}
          </UiText>
        </View>

        <SettingsGroup title={t('Account')}>
          <SettingsMenuItem
            icon={PencilIcon}
            iconTone='accent'
            title={t('Edit name')}
            showChevron={false}
            onPress={() => setOpenDialog('rename')}
          />
          <Link
            href={{
              pathname: '/settings/account/[accountGroupId]/connected-dapps',
              params: { accountGroupId: group.id },
            }}
            asChild
          >
            <SettingsMenuItem icon={PlugIcon} iconTone='success' title={t('Connected dapps')} />
          </Link>
          <Link
            href={{ pathname: '/settings/wallet/[walletId]', params: { walletId: group.walletId } }}
            asChild
          >
            <SettingsMenuItem
              icon={KeyRoundIcon}
              iconTone='warning'
              title={t('Wallet')}
              subtitle={t('Wallet {{number}}', { number: walletNumber })}
            />
          </Link>
          <LightningMenuItem accountGroupId={group.id} />
        </SettingsGroup>

        {canRemoveAccount && (
          <SettingsGroup title={t('Danger zone')}>
            <SettingsMenuItem
              icon={Trash2Icon}
              iconTone='danger'
              variant='danger'
              title={t('Remove account')}
              showChevron={false}
              onPress={() => setOpenDialog('remove')}
            />
          </SettingsGroup>
        )}
      </ScrollView>

      <RenameAccountDialog
        accountGroupId={group.id}
        name={group.name}
        isOpen={openDialog === 'rename'}
        onOpenChange={dialogChange('rename')}
      />
      <RemoveAccountDialog
        accountGroupId={group.id}
        name={group.name}
        isOpen={openDialog === 'remove'}
        onOpenChange={dialogChange('remove')}
      />
    </>
  )
}
