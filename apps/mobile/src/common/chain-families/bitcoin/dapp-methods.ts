import type { BitcoinWalletRpcMethod } from '@repo/wallet-rpc'
import type { TFunction } from 'i18next'

import type { DappMethodCopy } from '@/common/chain-families/chain-family-ui'

/**
 * The copy of every Bitcoin wallet method, with static keys so i18n typing and lint can see them.
 * `satisfies` fails when the family adds a method without copy here.
 */
export const bitcoinDappMethods = (t: TFunction) =>
  ({
    getAccountAddresses: {
      label: t('View addresses'),
      description: t("Share this account's Bitcoin address."),
    },
    signPsbt: {
      label: t('Sign transactions'),
      description: t('Sign Bitcoin transactions (PSBTs) for this account.'),
    },
    signMessage: {
      label: t('Sign messages'),
      description: t('Sign arbitrary messages with this account.'),
    },
    sendTransfer: {
      label: t('Send funds'),
      description: t('Send bitcoin from this account.'),
    },
  }) satisfies Record<BitcoinWalletRpcMethod, DappMethodCopy>
