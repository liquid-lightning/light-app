import {
  type PortfolioAsset,
  TransactionRefusedError,
  WALLET_RPC_ERROR_REASONS,
  WalletRpcError,
} from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import { assetReference } from '@/helpers/caip'

/** The wallet call a failure came from: the same core error reads differently per step. */
export type SendOperation = 'inspect' | 'max' | 'send'

/** The balance does not cover the amount and the fee: a problem of the amount field. */
export function isInsufficientFunds(error: unknown) {
  return error instanceof WalletRpcError && 'missingSats' in error.data
}

/**
 * The token itself is enough, the native asset for the network fee is not: the core names the
 * asset that is short. A native transfer pays its fee out of the same balance, so it never is.
 */
export function isFeeShortage(error: unknown, sent: Pick<PortfolioAsset, 'assetId' | 'isNative'>) {
  return (
    !sent.isNative &&
    error instanceof WalletRpcError &&
    'missingSats' in error.data &&
    error.data.assetId !== assetReference(sent.assetId)
  )
}

/**
 * The broadcast failed without the network saying no: the transfer may be out.
 * Sending again with the same idempotency key rebroadcasts the same transaction.
 */
export function isOutcomeUnknown(error: unknown) {
  return (
    error instanceof WalletRpcError &&
    error.data.stage === 'broadcast' &&
    error.data.reason === WALLET_RPC_ERROR_REASONS.WALLET_TRANSFER_FAILED
  )
}

/**
 * What a failed inspect, max estimate or send tells the user, chosen by the
 * core error's class and data. The form validated the address first, so an
 * address rejection reads as the call's generic failure.
 */
export function useSendErrorMessage() {
  const { t } = useTranslation()

  return (operation: SendOperation, error: unknown) => {
    // The refusal comes from the node and is shown as it is, like the extension does.
    if (error instanceof TransactionRefusedError) {
      return t('The network refused the transaction: {{reason}}', { reason: error.refusal })
    }

    if (error instanceof WalletRpcError) {
      if ('missingSats' in error.data) {
        return t('Not enough funds to cover the amount and the network fee.')
      }

      // Sending rebuilds the transfer at the quoted rate; a different fee means the review is stale.
      if (operation === 'send' && 'feeSats' in error.data) {
        return t('The network fee changed. Please review the transfer again.')
      }

      switch (error.data.stage) {
        case 'build':
          return t('Could not build the transfer.')
        case 'sign':
          return t('Could not sign the transfer.')
      }

      if (isOutcomeUnknown(error)) {
        return t(
          'The transfer may have been sent. Check your activity, or try again: it will not be paid twice.',
        )
      }
    }

    switch (operation) {
      case 'inspect':
        return t("Couldn't check the transfer. Try again.")
      case 'max':
        return t("Couldn't work out the maximum amount. Try again.")
      case 'send':
        return t("Couldn't send the transfer. Try again.")
    }
  }
}
