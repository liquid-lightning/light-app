import type { LightningWalletRpcMethod } from '@repo/wallet-core'
import type { TFunction } from 'i18next'

import type { DappMethodCopy } from '@/common/chain-families/chain-family-ui'

/**
 * The copy of every Lightning wallet method, the same in every family that serves them, with
 * static keys so i18n typing and lint can see them. `satisfies` fails when a method has no copy.
 */
export const lightningDappMethods = (t: TFunction) =>
  ({
    'lightning.getInfo': {
      label: t('View Lightning node info'),
      description: t("Share the public key, alias and network of this account's Lightning node."),
    },
    'lightning.getBalance': {
      label: t('View Lightning balance'),
      description: t('Share how much this account can send and receive over Lightning.'),
    },
    'lightning.makeInvoice': {
      label: t('Create invoices'),
      description: t('Create Lightning invoices that pay this account.'),
    },
    'lightning.lookupInvoice': {
      label: t('View payment status'),
      description: t("Share the status of this account's Lightning invoices and payments."),
    },
    'lightning.payInvoice': {
      label: t('Pay with Lightning'),
      description: t('Pay Lightning invoices from this account.'),
    },
    'lightning.signMessage': {
      label: t('Sign with the node key'),
      description: t("Sign messages with this account's Lightning node key."),
    },
    'lightning.verifyMessage': {
      label: t('Verify messages'),
      description: t("Check Lightning message signatures with this account's node."),
    },
  }) satisfies Record<LightningWalletRpcMethod, DappMethodCopy>
