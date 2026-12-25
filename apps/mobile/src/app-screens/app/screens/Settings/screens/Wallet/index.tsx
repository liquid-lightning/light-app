import { useQuery } from '@tanstack/react-query'
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { Alert, Button } from 'heroui-native'
import { Trash2Icon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { revealRecoveryPhrase, walletQueries } from '@/api/modules/wallet'
import { useConfirmLocalAuth } from '@/app-screens/app/hooks/use-confirm-local-auth'
import { KeepPhraseSafe } from '@/common/RecoveryPhrase/KeepPhraseSafe'
import { PhraseActions } from '@/common/RecoveryPhrase/PhraseActions'
import { PhraseWordGrid } from '@/common/RecoveryPhrase/PhraseWordGrid'
import { EMPTY_PHRASE_WORDS } from '@/common/RecoveryPhrase/RecoveryPhraseInput'
import ResetAppSheet from '@/common/ResetAppSheet'
import { listWallets, type WalletEntry } from '@/common/wallets'
import { logger } from '@/core/logging'
import UiButtonGhostDanger from '@/ui/UiButton/ghost-danger'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { RemovePhraseSheet } from './components/RemovePhraseSheet'

const log = logger.child({ module: 'recovery-phrase' })

/** One recovery phrase: its words, once it is the user who asks for them, and its removal. */
export default function WalletPage() {
  usePreventScreenCapture('settings-recovery-phrase')

  const { t } = useTranslation()
  const { walletId } = useLocalSearchParams<'/settings/wallet/[walletId]'>()
  const accounts = useQuery(walletQueries.accounts())
  // Removing it from here leaves the page once it is done.
  const [isRemoving, setIsRemoving] = useState(false)

  const { data } = accounts

  if (!data && accounts.isPending) {
    return (
      <UiPage scrollEnabled={false}>
        <UiSkeleton label={t('Loading the accounts')}>
          <UiSkeleton.Paragraph lines={2} />
          <PhraseWordGrid words={EMPTY_PHRASE_WORDS} isHidden />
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
  const wallet = wallets.find(candidate => candidate.walletId === walletId)

  if (!wallet && isRemoving) return null

  if (!wallet) return <Redirect href='/settings' />

  return (
    <RecoveryPhrase
      wallet={wallet}
      isOnlyPhrase={wallets.length === 1}
      onRemovingChange={setIsRemoving}
    />
  )
}

type Props = {
  wallet: WalletEntry
  /** Removing it leaves nothing on the device: that is the app's reset. */
  isOnlyPhrase: boolean
  onRemovingChange: (isRemoving: boolean) => void
}

function RecoveryPhrase({ wallet, isOnlyPhrase, onRemovingChange }: Props) {
  const { t } = useTranslation()
  const { confirm, element } = useConfirmLocalAuth()
  // Only ever in this state: never cached, stored or logged.
  const [phrase, setPhrase] = useState<string | null>(null)
  // Hidden again against shoulder surfing, without asking who it is a second time.
  const [isHidden, setIsHidden] = useState(false)
  const [hasRevealFailed, setHasRevealFailed] = useState(false)
  const [isRemoveOpen, setIsRemoveOpen] = useState(false)
  const isShown = phrase !== null && !isHidden
  // As many places as the phrase has words, so that showing it moves nothing.
  const hiddenWords = Array.from(
    { length: wallet.phraseWordCount ?? EMPTY_PHRASE_WORDS.length },
    () => '',
  )

  const show = async () => {
    if (phrase !== null) {
      setIsHidden(false)
      return
    }

    if (!(await confirm(t('Show recovery phrase')))) return

    // Every wallet on this device is a recovery phrase, so a failure here is
    // unexpected rather than a state the user can act on.
    try {
      setPhrase(revealRecoveryPhrase({ walletId: wallet.walletId }).phrase)
      setHasRevealFailed(false)
    } catch (error) {
      log.error('Revealing the recovery phrase failed', error)
      setHasRevealFailed(true)
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: isOnlyPhrase
            ? t('Recovery phrase')
            : t('Phrase {{number}}', { number: wallet.number }),
        }}
      />

      <UiPage
        footer={(() => {
          if (isShown) {
            return (
              <Button size='lg' onPress={() => router.back()}>
                {t('Done')}
              </Button>
            )
          }

          return (
            <UiButtonGhostDanger icon={Trash2Icon} onPress={() => setIsRemoveOpen(true)}>
              {t('Remove phrase')}
            </UiButtonGhostDanger>
          )
        })()}
      >
        <UiText variant='body-medium' className='text-muted'>
          <KeepPhraseSafe />
        </UiText>

        {hasRevealFailed && (
          <Alert status='danger'>
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>{t("Couldn't show the recovery phrase. Try again.")}</Alert.Title>
            </Alert.Content>
          </Alert>
        )}

        <PhraseWordGrid
          words={phrase?.trim().split(/\s+/u) ?? hiddenWords}
          isHidden={!isShown}
          onShow={() => void show()}
        />

        {isShown && <PhraseActions phrase={phrase} onHide={() => setIsHidden(true)} />}
      </UiPage>

      {element}
      {(() => {
        if (isOnlyPhrase) {
          return <ResetAppSheet isOpen={isRemoveOpen} onOpenChange={setIsRemoveOpen} />
        }

        return (
          <RemovePhraseSheet
            wallet={wallet}
            isOpen={isRemoveOpen}
            onOpenChange={setIsRemoveOpen}
            onRemovingChange={onRemovingChange}
          />
        )
      })()}
    </>
  )
}
