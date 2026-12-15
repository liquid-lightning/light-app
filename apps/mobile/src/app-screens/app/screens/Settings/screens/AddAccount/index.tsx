import { useQuery } from '@tanstack/react-query'
import { Redirect, useLocalSearchParams } from 'expo-router'
import { Button, Chip, SkeletonGroup, Tabs } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'

import { walletQueries } from '@/api/modules/wallet'
import {
  SettingsFieldSkeleton,
  SettingsPageSkeleton,
} from '@/app-screens/app/screens/Settings/components/SettingsSkeleton'
import { listWallets, type WalletEntry } from '@/app-screens/app/screens/Settings/wallets'
import { useAppPaddings } from '@/theme/utils'
import { UiEmpty, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'
import { UiText } from '@/ui/UiText'

import { CreateAccountForm } from './components/CreateAccountForm'
import { ImportAccountForm } from './components/ImportAccountForm'

type Mode = 'create' | 'import'

/**
 * Adds an account: the next one of a wallet, or one from another recovery
 * phrase. The `walletId` search param names the wallet; without it, the
 * selected account's wallet.
 */
export default function AddAccount() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { walletId } = useLocalSearchParams<'/settings/add-account'>()
  const accounts = useQuery(walletQueries.accounts())

  const { data } = accounts

  if (!data && accounts.isPending) {
    // The tabs, the helper text, the account type, then the create form.
    return (
      <SettingsPageSkeleton accessibilityLabel={t('Loading the accounts')} className='gap-6'>
        <SkeletonGroup.Item className='h-10 w-full rounded-full' />
        <View className='gap-2'>
          <SkeletonGroup.Item className='h-4 w-full rounded-md' />
          <SkeletonGroup.Item className='h-4 w-1/2 rounded-md' />
        </View>
        <View className='flex-row items-center justify-between'>
          <SkeletonGroup.Item className='h-4 w-28 rounded-md' />
          <SkeletonGroup.Item className='h-6 w-14 rounded-full' />
        </View>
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
            <UiEmptyTitle>{t("Couldn't load the accounts")}</UiEmptyTitle>
          </UiEmptyHeader>
          <Button onPress={() => void accounts.refetch()}>{t('Try again')}</Button>
        </UiEmpty>
      </View>
    )
  }

  const wallets = listWallets(data)
  const targetWalletId =
    typeof walletId === 'string'
      ? walletId
      : data.accountGroups.find(group => group.id === data.selectedAccountGroupId)?.walletId
  // The id comes from the URL, so it may name no wallet, or one just removed.
  const wallet = wallets.find(candidate => candidate.walletId === targetWalletId)

  if (!wallet) return <Redirect href='/settings' />

  return <AddAccountContent wallet={wallet} hasSeveralWallets={wallets.length > 1} />
}

type ContentProps = {
  wallet: WalletEntry
  hasSeveralWallets: boolean
}

function AddAccountContent({ wallet, hasSeveralWallets }: ContentProps) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const [mode, setMode] = useState<Mode>('create')

  const createHelperText = hasSeveralWallets
    ? t('Creates the next account from the recovery phrase of Wallet {{number}}.', {
        number: wallet.number,
      })
    : t("Creates the next account from this wallet's recovery phrase.")
  const helperText =
    mode === 'create' ? createHelperText : t('Adds an account from a different recovery phrase.')

  return (
    <View className='bg-background flex-1'>
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps='handled'
        // The system insets the content by the header, the safe area and the tab bar.
        contentInsetAdjustmentBehavior='automatic'
        style={{ flex: 1 }}
        contentContainerStyle={{
          gap: 24,
          paddingTop: 16,
          paddingBottom: 16,
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
        }}
      >
        <Tabs
          value={mode}
          onValueChange={value => setMode(value === 'import' ? 'import' : 'create')}
        >
          <Tabs.List>
            <Tabs.Indicator />
            <Tabs.Trigger value='create'>
              <Tabs.Label>{t('Create')}</Tabs.Label>
            </Tabs.Trigger>
            <Tabs.Trigger value='import'>
              <Tabs.Label>{t('Import')}</Tabs.Label>
            </Tabs.Trigger>
          </Tabs.List>
        </Tabs>

        <UiText variant='body-medium' className='text-muted'>
          {helperText}
        </UiText>

        <View className='flex-row items-center justify-between gap-3'>
          <UiText variant='body-medium' className='text-foreground'>
            {t('Account type')}
          </UiText>
          {/* The network's name, not translated. */}
          <Chip size='sm'>Liquid</Chip>
        </View>

        {/* Each mode owns its form, so switching starts the other one fresh. */}
        {mode === 'create' && <CreateAccountForm walletId={wallet.walletId} />}
        {mode === 'import' && <ImportAccountForm />}
      </KeyboardAwareScrollView>
    </View>
  )
}
