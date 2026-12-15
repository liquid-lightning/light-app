import type { LightningScope } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Alert } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { lightningMutations } from '@/api/modules/lightning'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useConfirmLocalAuth } from '@/app-screens/app/screens/Settings/hooks/use-confirm-local-auth'
import { emitter } from '@/core'
import UiButtonPending from '@/ui/UiButton/pending'

type Props = {
  scope: LightningScope
}

/**
 * Enable (plan §7.1): after the custody text and the user's confirmation, the
 * core recovers the account's existing node first and registers one only when
 * none exists, so a restored wallet gets "Lightning restored".
 */
export function EnableLightning({ scope }: Props) {
  const { t } = useTranslation()
  const { confirm, element } = useConfirmLocalAuth()
  const enable = useMutation(lightningMutations.enable(scope))
  const errorMessage = useLightningErrorMessage()

  const run = async () => {
    if (!(await confirm(t('Enable Lightning')))) return

    // The failure shows inline below; the mutation cache records it.
    const result = await enable.mutateAsync().catch(() => null)

    if (!result) return

    void emitter.emit('success', {
      message: result.restored ? t('Lightning restored') : t('Lightning is on'),
    })
  }

  return (
    <>
      {enable.isError && (
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>
              {errorMessage.ofError(enable.error, t("Couldn't turn on Lightning. Try again."))}
            </Alert.Title>
          </Alert.Content>
        </Alert>
      )}

      <UiButtonPending
        size='lg'
        isPending={enable.isPending}
        isDisabled={enable.isPending}
        onPress={() => void run()}
      >
        {t('Enable Lightning')}
      </UiButtonPending>

      {element}
    </>
  )
}
