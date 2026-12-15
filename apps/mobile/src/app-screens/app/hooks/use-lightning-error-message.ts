import { isLightningError, type LightningErrorCode, type LightningFailure } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

/**
 * User copy for Lightning failures, chosen by their typed code. Codes whose
 * meaning depends on the operation (`invalid-request`, `invalid-state`,
 * `not-found`, `provider`) and errors that are not Lightning errors take the
 * caller's operation-specific `fallback`. Pure: the caller presents the copy.
 */
export function useLightningErrorMessage() {
  const { t } = useTranslation()

  const byCode = {
    'not-available': t("Lightning isn't available on this network."),
    'not-enabled': t("Lightning isn't on for this account."),
    'wrong-network': t('The Lightning service runs on a different network.'),
    credentials: t("The Lightning service didn't accept this phone. Try again."),
    unavailable: t('Your node is still waking up. Try again in a moment.'),
    transport: t("Couldn't reach the Lightning service. Check your connection and try again."),
    'service-full': t("The Lightning service isn't taking new users right now."),
    'payment-failed': t("The payment didn't go through."),
    'invalid-request': null,
    'invalid-state': null,
    'not-found': null,
    provider: null,
  } satisfies Record<LightningErrorCode, string | null>

  const byFailure = {
    'node-failed': t('Your node stopped working.'),
    'node-deleting': t('The service is deleting your node.'),
    'wrong-network': t('The Lightning service runs on a different network.'),
    unreachable: t("Couldn't reach the Lightning service."),
    credentials: t("The Lightning service didn't accept this phone."),
  } satisfies Record<LightningFailure, string>

  /** A code a result carries (a failed payment, a refused faucet claim). */
  const ofCode = (code: LightningErrorCode, fallback: string) => byCode[code] ?? fallback

  return {
    ofCode,
    /** A rejection of a Lightning query or mutation. */
    ofError: (error: unknown, fallback: string) =>
      isLightningError(error) ? ofCode(error.code, fallback) : fallback,
    /** Why a `failed` status failed. */
    ofFailure: (failure: LightningFailure) => byFailure[failure],
  }
}
