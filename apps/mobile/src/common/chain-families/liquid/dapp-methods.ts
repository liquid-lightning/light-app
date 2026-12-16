import type { LiquidWalletRpcMethod } from '@repo/wallet-core'
import type { TFunction } from 'i18next'

import type { DappMethodCopy } from '@/common/chain-families/chain-family-ui'

/**
 * The copy of every Liquid wallet method, with static keys so i18n typing and lint can see them.
 * `satisfies` fails when the family adds a method without copy here.
 */
export const liquidDappMethods = (t: TFunction) =>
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
    processConfidentialTransaction: {
      label: t('Contract actions'),
      description: t('Sign and send contract actions that spend from this account.'),
    },
  }) satisfies Record<LiquidWalletRpcMethod, DappMethodCopy>
