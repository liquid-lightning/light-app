import type {
  BitcoinDescriptors,
  BitcoinEsploraClientLike,
  BitcoinNetwork,
  BitcoinWalletLike,
} from '@repo/wallet-native'

import type {
  AccountGroupId,
  KeySourceId,
} from '../../../../accounts/account-registry/model/identifiers'
import type { BitcoinChainRecord } from '../../chains/BitcoinChainRecord'

/** An account group's BIP-84 account on one Bitcoin chain, loaded while the wallet is unlocked. */
export type BitcoinAccount = {
  accountGroupId: AccountGroupId
  /** N in `m/84'/coin'/N'`. */
  accountIndex: number
  /** The first external address (`…/0/0`), which names the account to dapps. */
  address: string
  chain: BitcoinChainRecord
  client: BitcoinEsploraClientLike
  descriptors: BitcoinDescriptors
  keySourceId?: KeySourceId
  network: BitcoinNetwork
  /** `m/84'/<coin>'/<N>'`. */
  path: string
  /** The watch-only BDK wallet over `descriptors`. */
  wallet: BitcoinWalletLike
}
