import type { AccountsState, WalletId } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Button } from 'heroui-native'
import { DownloadIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { walletQueries } from '@/api/modules/wallet'
import { AddAccountSheet } from '@/app-screens/app/screens/Settings/components/AddAccountSheet'
import { listWallets } from '@/common/wallets'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { PhraseCard } from './components/PhraseCard'

/** Every account by the recovery phrase it comes from, and the ways to get more. */
export default function Accounts() {
  const { t } = useTranslation()
  const accounts = useQuery(walletQueries.accounts())
  const { data } = accounts

  if (!data && accounts.isPending) {
    return (
      <UiPage scrollEnabled={false}>
        <UiSkeleton label={t('Loading the accounts')}>
          <UiSkeleton.List rows={3} prefix='avatar' hasDescription suffixLines={0} hasSeparators />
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

  return <AccountsContent accounts={data} />
}

function AccountsContent({ accounts }: { accounts: AccountsState }) {
  const { t } = useTranslation()
  const wallets = listWallets(accounts)
  const currentWalletId = accounts.accountGroups.find(
    group => group.id === accounts.selectedAccountGroupId,
  )?.walletId
  // One phrase open at a time: the current account's until another is picked, null once closed.
  const [pickedId, setPickedId] = useState<WalletId | null>()
  const openId = pickedId === undefined ? currentWalletId : pickedId
  // The phrase stays named while its sheet goes down.
  const [adding, setAdding] = useState<{ walletId: WalletId; isOpen: boolean } | null>(null)
  const target = wallets.find(wallet => wallet.walletId === adding?.walletId)

  return (
    <UiPage className='gap-3'>
      {wallets.map(wallet => (
        <PhraseCard
          key={wallet.walletId}
          wallet={wallet}
          selectedAccountGroupId={accounts.selectedAccountGroupId}
          isCollapsible={wallets.length > 1}
          isOpen={wallets.length === 1 || wallet.walletId === openId}
          onOpenChange={isOpen => setPickedId(isOpen ? wallet.walletId : null)}
          onAdd={() => setAdding({ walletId: wallet.walletId, isOpen: true })}
        />
      ))}
      <Link href='/settings/import-phrase' asChild>
        <Button variant='ghost'>
          <UiLucideIcon as={DownloadIcon} size={18} className='text-foreground' />
          <Button.Label>{t('Import another phrase')}</Button.Label>
        </Button>
      </Link>
      {adding && target && (
        <AddAccountSheet
          isOpen={adding.isOpen}
          onOpenChange={isOpen => setAdding(current => current && { ...current, isOpen })}
          wallet={target}
        />
      )}
    </UiPage>
  )
}
