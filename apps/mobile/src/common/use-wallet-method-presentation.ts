import { LIQUID_CHAIN_GROUP_ID, type LiquidWalletRpcMethod } from '@repo/wallet-core'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

type MethodCopy = { label: string; description: string }

type ChainGroupCopy<MethodId extends string> = {
  name: string
  methods: Record<MethodId, MethodCopy>
}

// The app's copy for every wallet method of every chain group, with static keys
// so i18n typing and lint can see them. `satisfies` fails when a group adds a
// method without copy here.
const chainGroupCopy = (t: TFunction) => ({
  [LIQUID_CHAIN_GROUP_ID]: {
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
    },
  } satisfies ChainGroupCopy<LiquidWalletRpcMethod>,
})

/**
 * Translates chain groups and their wallet methods. An unknown group has no
 * name (callers show its chains' names, never the id); an unknown method has
 * no copy (callers show the method id as a machine value).
 */
export function useWalletMethodPresentation(): {
  chainGroupName: (chainGroupId: string) => string | undefined
  method: (chainGroupId: string, methodId: string) => MethodCopy | undefined
} {
  const { t } = useTranslation()
  const copy: Record<string, ChainGroupCopy<string>> = chainGroupCopy(t)
  const chainGroup = (chainGroupId: string) =>
    Object.hasOwn(copy, chainGroupId) ? copy[chainGroupId] : undefined

  return {
    chainGroupName: chainGroupId => chainGroup(chainGroupId)?.name,
    method: (chainGroupId, methodId) => {
      const methods = chainGroup(chainGroupId)?.methods

      return methods !== undefined && Object.hasOwn(methods, methodId)
        ? methods[methodId]
        : undefined
    },
  }
}
