import type { WalletMethodId } from '@repo/wallet-core'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

type MethodCopy = { label: string; description: string }

// The app's copy for every method in the core's `WALLET_METHOD_PRESENTATION`,
// with static keys so i18n typing and lint can see them. `satisfies` fails
// when the core adds a method without copy here.
const methodCopy = (t: TFunction) =>
  ({
    getAddress: {
      label: t('View addresses'),
      description: t("Share this account's receive addresses, including confidential ones."),
    },
    getBalance: {
      label: t('View balance'),
      description: t("Share this account's asset balances."),
    },
    getUTXOs: {
      label: t('View coins'),
      description: t("Share this account's individual coins (unspent outputs)."),
    },
    getWalletDescriptor: {
      label: t('Read public descriptor'),
      description: t("Share this account's public wallet descriptor (without blinding keys)."),
    },
    getIdentityPublicKey: {
      label: t('View identity key'),
      description: t('Share the identity key.'),
    },
    signPset: {
      label: t('Sign transactions'),
      description: t('Sign Liquid transactions (PSETs) for this account.'),
    },
    sendTransfer: {
      label: t('Send funds'),
      description: t('Send assets from this account.'),
    },
    signMessage: {
      label: t('Sign messages'),
      description: t('Sign arbitrary messages with this account.'),
    },
    signIdentity: {
      label: t('Prove identity'),
      description: t("Sign identity challenges with this account's identity key."),
    },
    getIdentitySharedKey: {
      label: t('Derive shared secret'),
      description: t("Derive a shared secret between this account's identity and another party."),
    },
  }) satisfies Record<WalletMethodId, MethodCopy>

/**
 * Translates a wallet method id from the core's `WALLET_METHOD_PRESENTATION`.
 * An unknown method has no copy; callers show its id as a machine value.
 */
export function useWalletMethodPresentation(): (method: string) => MethodCopy | undefined {
  const { t } = useTranslation()
  const copy: Record<string, MethodCopy> = methodCopy(t)

  return method => (Object.hasOwn(copy, method) ? copy[method] : undefined)
}
