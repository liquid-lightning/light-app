import type { AccountGroupRecord, AccountsState } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link, Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { Button, ListGroup, Separator, SkeletonGroup } from 'heroui-native'
import { KeyRoundIcon, PencilIcon, PlugIcon, Trash2Icon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { RenameAccountDialog } from '@/app-screens/app/components/RenameAccountDialog'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import {
  SettingsGroupSkeleton,
  SettingsPageSkeleton,
} from '@/app-screens/app/screens/Settings/components/SettingsSkeleton'
import { listWallets } from '@/app-screens/app/screens/Settings/wallets'
import { useAppPaddings } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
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
      <SettingsPageSkeleton accessibilityLabel={t('Loading the accounts')}>
        <View className='mb-8 items-center gap-3'>
          <SkeletonGroup.Item className='size-16 rounded-full' />
          <SkeletonGroup.Item className='h-7 w-40 rounded-md' />
        </View>
        <SettingsGroupSkeleton rows={3} leading='icon' />
      </SettingsPageSkeleton>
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
          <ListGroup.Item accessibilityRole='button' onPress={() => setOpenDialog('rename')}>
            <ListGroup.ItemPrefix>
              <UiLucideIcon as={PencilIcon} size={20} className='text-accent' />
            </ListGroup.ItemPrefix>
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle>{t('Edit name')}</ListGroup.ItemTitle>
            </ListGroup.ItemContent>
          </ListGroup.Item>
          <Separator />
          <Link
            href={{
              pathname: '/settings/account/[accountGroupId]/connected-dapps',
              params: { accountGroupId: group.id },
            }}
            asChild
          >
            <ListGroup.Item>
              <ListGroup.ItemPrefix>
                <UiLucideIcon as={PlugIcon} size={20} className='text-success' />
              </ListGroup.ItemPrefix>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Connected dapps')}</ListGroup.ItemTitle>
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </ListGroup.Item>
          </Link>
          <Separator />
          <Link
            href={{ pathname: '/settings/wallet/[walletId]', params: { walletId: group.walletId } }}
            asChild
          >
            <ListGroup.Item>
              <ListGroup.ItemPrefix>
                <UiLucideIcon as={KeyRoundIcon} size={20} className='text-warning' />
              </ListGroup.ItemPrefix>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Wallet')}</ListGroup.ItemTitle>
                <ListGroup.ItemDescription>
                  {t('Wallet {{number}}', { number: walletNumber })}
                </ListGroup.ItemDescription>
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </ListGroup.Item>
          </Link>
          {/* Leads with its own separator: it shows only where Lightning is available. */}
          <LightningMenuItem accountGroupId={group.id} />
        </SettingsGroup>

        {canRemoveAccount && (
          <SettingsGroup title={t('Danger zone')}>
            <ListGroup.Item accessibilityRole='button' onPress={() => setOpenDialog('remove')}>
              <ListGroup.ItemPrefix>
                <UiLucideIcon as={Trash2Icon} size={20} className='text-danger' />
              </ListGroup.ItemPrefix>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle className='text-danger'>
                  {t('Remove account')}
                </ListGroup.ItemTitle>
              </ListGroup.ItemContent>
            </ListGroup.Item>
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
