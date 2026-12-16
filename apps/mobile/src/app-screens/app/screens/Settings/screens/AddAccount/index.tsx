import { CHAIN_FAMILIES } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { Chip, SkeletonGroup, Tabs } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { listWallets, type WalletEntry } from '@/app-screens/app/screens/Settings/wallets'
import { familyUi } from '@/common/chain-families'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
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
  const { walletId, mode } = useLocalSearchParams<'/settings/add-account'>()
  const accounts = useQuery(walletQueries.accounts())

  const { data } = accounts

  if (!data && accounts.isPending) {
    // The tabs, the helper text, the account type, then the create form.
    return (
      <UiPage scrollEnabled={false}>
        <UiSkeleton label={t('Loading the accounts')}>
          <SkeletonGroup.Item className='h-10 w-full rounded-full' />
          <UiSkeleton.Paragraph lines={2} />
          <View className='flex-row items-center justify-between'>
            <SkeletonGroup.Item className='h-4 w-28 rounded-md' />
            <SkeletonGroup.Item className='h-6 w-14 rounded-full' />
          </View>
          <UiSkeleton.Field />
          <UiSkeleton.Button size='lg' />
        </UiSkeleton>
      </UiPage>
    )
  }

  if (!data) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't load the accounts")}
          onRetry={() => void accounts.refetch()}
          isRetrying={accounts.isFetching}
        />
      </UiPage>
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

  return (
    <AddAccountContent
      wallet={wallet}
      hasSeveralWallets={wallets.length > 1}
      mode={mode === 'import' ? 'import' : 'create'}
    />
  )
}

type ContentProps = {
  wallet: WalletEntry
  hasSeveralWallets: boolean
  /** From the `mode` search param: create unless it names import. */
  mode: Mode
}

function AddAccountContent({ wallet, hasSeveralWallets, mode }: ContentProps) {
  const { t } = useTranslation()

  const createHelperText = hasSeveralWallets
    ? t('Creates the next account from the recovery phrase of Wallet {{number}}.', {
        number: wallet.number,
      })
    : t("Creates the next account from this wallet's recovery phrase.")

  return (
    <UiPage isKeyboardAware>
      <Tabs
        value={mode}
        onValueChange={value =>
          router.setParams({ mode: value === 'import' ? 'import' : 'create' })
        }
        className='gap-6'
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

        {/* Each mode owns its form, so switching starts the other one fresh. */}
        <Tabs.Content value='create' className='gap-6'>
          <ModeIntro helperText={createHelperText} />
          <CreateAccountForm walletId={wallet.walletId} />
        </Tabs.Content>
        <Tabs.Content value='import' className='gap-6'>
          <ModeIntro helperText={t('Adds an account from a different recovery phrase.')} />
          <ImportAccountForm />
        </Tabs.Content>
      </Tabs>
    </UiPage>
  )
}

/** What the mode does, and the families an account holds. */
function ModeIntro({ helperText }: { helperText: string }) {
  const { t } = useTranslation()

  return (
    <>
      <UiText variant='body-medium' className='text-muted'>
        {helperText}
      </UiText>

      <View className='flex-row items-center justify-between gap-3'>
        <UiText variant='body-medium' className='text-foreground'>
          {t('Account type')}
        </UiText>
        {/* An account holds every family; their names are brands, not translated. */}
        <View className='flex-row flex-wrap justify-end gap-1'>
          {CHAIN_FAMILIES.map(family => (
            <Chip key={family} size='sm'>
              {familyUi(family).name}
            </Chip>
          ))}
        </View>
      </View>
    </>
  )
}
