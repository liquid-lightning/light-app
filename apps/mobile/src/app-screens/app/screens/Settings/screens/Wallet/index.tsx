import { useQuery } from '@tanstack/react-query'
import { Link, Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { Button, ListGroup, SkeletonGroup } from 'heroui-native'
import { PlusIcon, Trash2Icon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import {
  SettingsGroupSkeleton,
  SettingsPageSkeleton,
} from '@/app-screens/app/screens/Settings/components/SettingsSkeleton'
import { listWallets } from '@/app-screens/app/screens/Settings/wallets'
import { useAppPaddings } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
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
    // The gate: its note, its button, then the page's groups.
    return (
      <SettingsPageSkeleton accessibilityLabel={t('Loading the accounts')} className='gap-4'>
        <View className='gap-2'>
          <SkeletonGroup.Item className='h-4 w-full rounded-md' />
          <SkeletonGroup.Item className='h-4 w-2/3 rounded-md' />
        </View>
        <View className='gap-3 pt-4'>
          <SkeletonGroup.Item className='h-12 w-full rounded-full' />
          <SettingsGroupSkeleton rows={1} leading='icon' />
          <SettingsGroupSkeleton rows={1} leading='icon' />
        </View>
      </SettingsPageSkeleton>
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
              <ListGroup.Item>
                <ListGroup.ItemPrefix>
                  <UiLucideIcon as={PlusIcon} size={20} className='text-accent' />
                </ListGroup.ItemPrefix>
                <ListGroup.ItemContent>
                  <ListGroup.ItemTitle>{t('Add account')}</ListGroup.ItemTitle>
                </ListGroup.ItemContent>
                <ListGroup.ItemSuffix />
              </ListGroup.Item>
            </Link>
          </SettingsGroup>
          <SettingsGroup title={t('Danger zone')}>
            <ListGroup.Item accessibilityRole='button' onPress={() => setIsRemoveOpen(true)}>
              <ListGroup.ItemPrefix>
                <UiLucideIcon as={Trash2Icon} size={20} className='text-danger' />
              </ListGroup.ItemPrefix>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle className='text-danger'>
                  {t('Remove wallet')}
                </ListGroup.ItemTitle>
              </ListGroup.ItemContent>
            </ListGroup.Item>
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
