import { LIQUID_SEND_TRANSFER_ACTION, LIQUID_SIGN_PSET_ACTION } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

/**
 * Names the action a transaction is stored under. The wallet's own actions
 * are translated; a label a dapp supplied is shown as the dapp wrote it.
 */
export function useActionLabel() {
  const { t } = useTranslation()

  return (action: string) => {
    if (action === LIQUID_SEND_TRANSFER_ACTION) return t('Send', { context: 'activity' })
    if (action === LIQUID_SIGN_PSET_ACTION) return t('Signed transaction')

    return action
  }
}
