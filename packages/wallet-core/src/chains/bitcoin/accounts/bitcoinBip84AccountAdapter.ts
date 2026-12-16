import type { AccountTypeAdapter } from '../../../accounts/account-registry/adapters/AccountTypeAdapter'
import { BITCOIN_FAMILY } from '../chains/BitcoinChainRecord'

export type BitcoinBip84AccountContext = {
  /** N in `m/84'/coin'/N'`: the account group's index in its wallet. */
  accountIndex: number
  /** The first external address (`…/0/0`), which names the account (Reown's account id). */
  address: string
  /** `m/84'/<coin>'/<N>'`. */
  path: string
}

/** A BIP-84 (P2WPKH) account of the wallet's phrase on one Bitcoin chain. */
export const bitcoinBip84AccountAdapter = {
  family: BITCOIN_FAMILY,
  id: 'bitcoin:bip84',
  materialize: ({ chainId, context }) => ({
    accountIdentifier: `${chainId}:${context.address}` as const,
    derivation: { accountIndex: context.accountIndex, path: context.path, standard: 'bip84' },
  }),
} as const satisfies AccountTypeAdapter<BitcoinBip84AccountContext>
