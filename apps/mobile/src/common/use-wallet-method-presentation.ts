import { LIQUID_DAPP_FAMILY_ID, type LiquidDappMethodId } from '@repo/wallet-core'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

type MethodCopy = { label: string; description: string }

type FamilyCopy<MethodId extends string> = { name: string; methods: Record<MethodId, MethodCopy> }

// The app's copy for every method of every dApp chain family, with static keys
// so i18n typing and lint can see them. `satisfies` fails when a family adds a
// method without copy here.
const familyCopy = (t: TFunction) => ({
  [LIQUID_DAPP_FAMILY_ID]: {
    // A brand name, the same in every language.
    name: 'Liquid',
    methods: {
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
      processConfidentialTransaction: {
        label: t('Process confidential transactions'),
        description: t("Unblind confidential transactions with this account's blinding keys."),
      },
      wallet_addChain: {
        label: t('Add networks'),
        description: t('Ask to add a Liquid network to the wallet.'),
      },
      wallet_switchChain: {
        label: t('Switch networks'),
        description: t('Ask to use another network the wallet knows.'),
      },
    },
  } satisfies FamilyCopy<LiquidDappMethodId>,
})

/**
 * Translates dApp chain families and their methods. An unknown family has no
 * name (callers show its chains' names, never the id); an unknown method has
 * no copy (callers show the method id as a machine value).
 */
export function useWalletMethodPresentation(): {
  familyName: (familyId: string) => string | undefined
  method: (familyId: string, methodId: string) => MethodCopy | undefined
} {
  const { t } = useTranslation()
  const copy: Record<string, FamilyCopy<string>> = familyCopy(t)
  const family = (familyId: string) => (Object.hasOwn(copy, familyId) ? copy[familyId] : undefined)

  return {
    familyName: familyId => family(familyId)?.name,
    method: (familyId, methodId) => {
      const methods = family(familyId)?.methods

      return methods !== undefined && Object.hasOwn(methods, methodId)
        ? methods[methodId]
        : undefined
    },
  }
}
