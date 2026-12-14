import type { AccountGroupId } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { walletMutations } from '@/api/modules/wallet'
import { emitter } from '@/core'

/**
 * Disconnects dapps from one account. The core's message is not product copy:
 * the mutation cache records the failure and the user gets a localized one.
 */
export function useDisconnectDapp(accountGroupId: AccountGroupId) {
  const { t } = useTranslation()
  const revoke = useMutation(walletMutations.revokeDappSession())

  const disconnect = (sessionId: string, onDisconnected?: () => void) => {
    revoke.mutate(
      { sessionId, accountGroupId },
      {
        onSuccess: onDisconnected,
        onError: () => {
          void emitter.emit('error', { message: t("Couldn't disconnect the dapp. Try again.") })
        },
      },
    )
  }

  return {
    disconnect,
    disconnectingId: revoke.isPending ? revoke.variables.sessionId : null,
    // The refetched list drops a disconnected dapp before `onDisconnected` runs.
    disconnectedId: revoke.isSuccess ? revoke.variables.sessionId : null,
  }
}
