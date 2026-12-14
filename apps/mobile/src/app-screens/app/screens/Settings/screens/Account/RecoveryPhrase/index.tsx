import { useQuery } from '@tanstack/react-query'
import { Redirect, useLocalSearchParams } from 'expo-router'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { Button, Spinner } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { useAppPaddings } from '@/theme/utils'
import { UiEmpty, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

import { RecoveryPhraseGate } from './components/RecoveryPhraseGate'
import { RecoveryPhraseView } from './components/RecoveryPhraseView'

/** An account's recovery phrase, shown once the user confirmed it's them. */
export default function RecoveryPhrase() {
  // Covers the gate too: the phrase replaces it on the same screen.
  usePreventScreenCapture('settings-recovery-phrase')

  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { accountGroupId } =
    useLocalSearchParams<'/settings/account/[accountGroupId]/recovery-phrase'>()
  const accounts = useQuery(walletQueries.accounts())
  // Only ever in this state: never cached, stored or logged.
  const [phrase, setPhrase] = useState<string | null>(null)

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

  // The id comes from the URL: only an account of this wallet is trusted.
  const account = data.accountGroups.find(group => group.id === accountGroupId)

  if (!account) return <Redirect href='/settings' />

  if (phrase === null) {
    return <RecoveryPhraseGate accountGroupId={account.id} onRevealed={setPhrase} />
  }

  return <RecoveryPhraseView phrase={phrase} />
}
