import { LIQUID_NETWORK_KINDS, type LiquidNetworkKind } from '@repo/wallet-core'
import type { TFunction } from 'i18next'

/** The names of the Liquid network kinds: the public networks' are proper names, kept as they are. */
export const liquidNetworkKindLabels = (t: TFunction) =>
  ({
    [LIQUID_NETWORK_KINDS.MAINNET]: 'Liquid',
    [LIQUID_NETWORK_KINDS.TESTNET]: 'Liquid Testnet',
    [LIQUID_NETWORK_KINDS.REGTEST]: t('Regtest (custom)'),
  }) satisfies Record<LiquidNetworkKind, string>
