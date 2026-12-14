import type { AccountGroupId } from '@repo/wallet-core'
import { AlertTriangleIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { revealRecoveryPhrase } from '@/api/modules/wallet'
import { useConfirmLocalAuth } from '@/app-screens/app/screens/Settings/hooks/use-confirm-local-auth'
import { logger } from '@/core/logging'
import { UiAlert, UiAlertDescription } from '@/ui/UiAlert'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

import { RecoveryPhrasePage } from './RecoveryPhrasePage'

const log = logger.child({ module: 'recovery-phrase' })

type Props = {
  accountGroupId: AccountGroupId
  onRevealed: (phrase: string) => void
}

/** Asks the user to confirm it's them before the phrase is read. */
export function RecoveryPhraseGate({ accountGroupId, onRevealed }: Props) {
  const { t } = useTranslation()
  const { confirm, element } = useConfirmLocalAuth()
  const [isConfirming, setIsConfirming] = useState(false)
  const [hasRevealFailed, setHasRevealFailed] = useState(false)

  const reveal = async () => {
    setIsConfirming(true)
    const isConfirmed = await confirm(t('Show recovery phrase'))
    setIsConfirming(false)

    if (!isConfirmed) return

    // Every account on this device comes from a recovery phrase, so a failure
    // here is unexpected rather than a state the user can act on.
    try {
      onRevealed(revealRecoveryPhrase({ accountGroupId }).phrase)
    } catch (error) {
      log.error('Revealing the recovery phrase failed', error)
      setHasRevealFailed(true)
    }
  }

  return (
    <RecoveryPhrasePage
      footer={
        <UiButtonPending
          size='lg'
          isPending={isConfirming}
          isDisabled={isConfirming}
          onPress={() => void reveal()}
        >
          {t('Show recovery phrase')}
        </UiButtonPending>
      }
    >
      <UiText variant='body-medium' className='text-muted'>
        {t("Confirm it's you to show the recovery phrase. Make sure nobody can see the screen.")}
      </UiText>

      {hasRevealFailed && (
        <UiAlert variant='destructive' icon={AlertTriangleIcon}>
          <UiAlertDescription>
            {t("Couldn't show the recovery phrase. Try again.")}
          </UiAlertDescription>
        </UiAlert>
      )}

      {element}
    </RecoveryPhrasePage>
  )
}
