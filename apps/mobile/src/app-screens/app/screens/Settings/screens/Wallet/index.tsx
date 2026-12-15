import { useQuery } from '@tanstack/react-query'
import { Link, Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { Button, Spinner } from 'heroui-native'
import { PlusIcon, Trash2Icon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { SettingsMenuItem } from '@/app-screens/app/components/SettingsMenuItem'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import { listWallets } from '@/app-screens/app/screens/Settings/wallets'
import { useAppPaddings } from '@/theme/utils'
import { UiEmpty, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

import { RecoveryPhraseGate } from './components/RecoveryPhraseGate'
import { RecoveryPhraseView } from './components/RecoveryPhraseView'
import { RemoveWalletDialog } from './components/RemoveWalletDialog'

/**
 * One wallet: show its recovery phrase once the user confirmed it's them, add
 * an account derived from it, or remove it.
 */
export default function WalletPage() {
  // Covers the gate too: the phrase replaces it on the same screen.
  usePreventScreenCapture('settings-recovery-phrase')

  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { walletId } = useLocalSearchParams<'/settings/wallet/[walletId]'>()
  const accounts = useQuery(walletQueries.accounts())
  // Only ever in this state: never cached, stored or logged.
  const [phrase, setPhrase] = useState<string | null>(null)
  const [isRemoveOpen, setIsRemoveOpen] = useState(false)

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
            <UiEmptyTitle>
              {t('Something went wrong while reading the wallet. Try again.')}
            </UiEmptyTitle>
          </UiEmptyHeader>
          <Button onPress={() => void accounts.refetch()}>{t('Try again')}</Button>
        </UiEmpty>
      </View>
    )
  }

  const wallets = listWallets(data)
  // The id comes from the URL, so it may name no wallet, or one just removed.
  const entry = wallets.find(candidate => candidate.walletId === walletId)

  if (!entry) return <Redirect href='/settings' />

  return (
    <>
      <Stack.Screen options={{ title: t('Wallet {{number}}', { number: entry.number }) }} />

      {phrase === null ? (
        <RecoveryPhraseGate walletId={entry.walletId} onRevealed={setPhrase}>
          <SettingsGroup title={t('Accounts')}>
            <Link
              href={{ pathname: '/settings/add-account', params: { walletId: entry.walletId } }}
              asChild
            >
              <SettingsMenuItem icon={PlusIcon} iconTone='accent' title={t('Add account')} />
            </Link>
          </SettingsGroup>
          <SettingsGroup title={t('Danger zone')}>
            <SettingsMenuItem
              icon={Trash2Icon}
              iconTone='danger'
              variant='danger'
              title={t('Remove wallet')}
              showChevron={false}
              onPress={() => setIsRemoveOpen(true)}
            />
          </SettingsGroup>
        </RecoveryPhraseGate>
      ) : (
        <RecoveryPhraseView phrase={phrase} />
      )}

      <RemoveWalletDialog
        walletId={entry.walletId}
        isLastWallet={wallets.length === 1}
        isOpen={isRemoveOpen}
        onOpenChange={setIsRemoveOpen}
      />
    </>
  )
}
