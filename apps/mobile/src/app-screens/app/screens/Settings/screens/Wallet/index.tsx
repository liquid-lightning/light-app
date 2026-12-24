import { useQuery } from '@tanstack/react-query'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { ListGroup } from 'heroui-native'
import { PlusIcon, Trash2Icon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { AddAccountSheet } from '@/app-screens/app/screens/Settings/components/AddAccountSheet'
import { listWallets } from '@/common/wallets'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import UiListGroupPressableItemDanger from '@/ui/UiListGroup/pressable-item-danger'
import UiListGroupSection from '@/ui/UiListGroup/section'
import UiListGroupSectionSkeleton from '@/ui/UiListGroup/section-skeleton'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { RecoveryPhraseGate } from './components/RecoveryPhraseGate'
import { RecoveryPhraseView } from './components/RecoveryPhraseView'
import { RemoveWalletSheet } from './components/RemoveWalletSheet'

/**
 * One wallet: show its recovery phrase once the user confirmed it's them, add
 * an account derived from it, or remove it.
 */
export default function WalletPage() {
  // Covers the gate too: the phrase replaces it on the same screen.
  usePreventScreenCapture('settings-recovery-phrase')

  const { t } = useTranslation()
  const { walletId } = useLocalSearchParams<'/settings/wallet/[walletId]'>()
  const accounts = useQuery(walletQueries.accounts())
  // Only ever in this state: never cached, stored or logged.
  const [phrase, setPhrase] = useState<string | null>(null)
  const [isRemoveOpen, setIsRemoveOpen] = useState(false)
  const [isAddOpen, setIsAddOpen] = useState(false)

  const { data } = accounts

  if (!data && accounts.isPending) {
    // The gate: its note, its button, then the page's groups.
    return (
      <UiPage scrollEnabled={false}>
        <UiSkeleton label={t('Loading the accounts')} className='gap-4'>
          <UiSkeleton.Paragraph lines={2} />
          <View className='gap-3 pt-4'>
            <UiSkeleton.Button size='lg' />
            <View className='gap-6'>
              <UiListGroupSectionSkeleton rows={1} prefix='icon' />
              <UiListGroupSectionSkeleton rows={1} prefix='icon' />
            </View>
          </View>
        </UiSkeleton>
      </UiPage>
    )
  }

  if (!data) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t('Something went wrong while reading the wallet. Try again.')}
          onRetry={() => void accounts.refetch()}
          isRetrying={accounts.isFetching}
        />
      </UiPage>
    )
  }

  const wallets = listWallets(data)
  // The id comes from the URL, so it may name no wallet, or one just removed.
  const entry = wallets.find(candidate => candidate.walletId === walletId)

  if (!entry) return <Redirect href='/settings' />

  return (
    <>
      <Stack.Screen options={{ title: t('Phrase {{number}}', { number: entry.number }) }} />

      {(() => {
        if (phrase !== null) return <RecoveryPhraseView phrase={phrase} />

        return (
          <RecoveryPhraseGate walletId={entry.walletId} onRevealed={setPhrase}>
            <View className='gap-6'>
              <UiListGroupSection title={t('Accounts')}>
                <UiListGroupPressableItem onPress={() => setIsAddOpen(true)}>
                  <ListGroup.ItemPrefix>
                    <UiLucideIcon as={PlusIcon} size={20} className='text-accent' />
                  </ListGroup.ItemPrefix>
                  <ListGroup.ItemContent>
                    <ListGroup.ItemTitle>{t('Add account')}</ListGroup.ItemTitle>
                  </ListGroup.ItemContent>
                  <ListGroup.ItemSuffix />
                </UiListGroupPressableItem>
              </UiListGroupSection>
              <UiListGroupSection title={t('Danger zone')}>
                <UiListGroupPressableItemDanger
                  icon={Trash2Icon}
                  title={t('Remove wallet')}
                  onPress={() => setIsRemoveOpen(true)}
                />
              </UiListGroupSection>
            </View>
          </RecoveryPhraseGate>
        )
      })()}

      <AddAccountSheet isOpen={isAddOpen} onOpenChange={setIsAddOpen} wallet={entry} />
      <RemoveWalletSheet
        walletId={entry.walletId}
        isLastWallet={wallets.length === 1}
        isOpen={isRemoveOpen}
        onOpenChange={setIsRemoveOpen}
      />
    </>
  )
}
