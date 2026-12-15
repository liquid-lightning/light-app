import {
  LIGHTNING_LABEL_ORIGIN,
  LIQUID_SEND_TRANSFER_ACTION,
  LIQUID_SIGN_PSET_ACTION,
  type LightningWalletAction,
} from '@repo/wallet-core'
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

/**
 * Names a wallet transaction that moved funds between the wallet and its
 * Lightning node; null for any other label (a dapp's).
 */
export function useLightningMoveLabel() {
  const { t } = useTranslation()

  const names = {
    'top-up': t('Lightning top-up'),
    withdraw: t('Lightning withdrawal'),
  } satisfies Record<LightningWalletAction, string>

  return (label: { origin: string; action: string }) => {
    if (label.origin !== LIGHTNING_LABEL_ORIGIN || !Object.hasOwn(names, label.action)) return null

    return names[label.action as LightningWalletAction]
  }
}
