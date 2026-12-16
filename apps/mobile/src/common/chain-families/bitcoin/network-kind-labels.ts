import { BITCOIN_NETWORK_KINDS, type BitcoinNetworkKind } from '@repo/wallet-core'
import type { TFunction } from 'i18next'

/** The names of the Bitcoin network kinds: the public networks' are proper names, kept as they are. */
export const bitcoinNetworkKindLabels = (t: TFunction) =>
  ({
    [BITCOIN_NETWORK_KINDS.MAINNET]: 'Bitcoin',
    [BITCOIN_NETWORK_KINDS.TESTNET]: 'Testnet3',
    [BITCOIN_NETWORK_KINDS.TESTNET4]: 'Testnet4',
    [BITCOIN_NETWORK_KINDS.SIGNET]: 'Signet',
    [BITCOIN_NETWORK_KINDS.REGTEST]: t('Regtest (custom)'),
  }) satisfies Record<BitcoinNetworkKind, string>
