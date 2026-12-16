import type { BitcoinNetwork } from '@repo/wallet-native'

import type { WalletNative } from '../../../../ports'
import { BITCOIN_NETWORK_KINDS, type BitcoinNetworkKind } from '../../chains/BitcoinChainRecord'

/**
 * The Bitcoin crate of `@repo/wallet-native` (BDK and its Esplora client): the only native code
 * the Bitcoin family reaches.
 */
export type BitcoinNative = Pick<
  WalletNative,
  | 'BitcoinError'
  | 'BitcoinEsploraClient'
  | 'BitcoinKeychain'
  | 'BitcoinMessageProtocol'
  | 'BitcoinNetwork'
  | 'BitcoinPsbt'
  | 'BitcoinSighashType'
  | 'BitcoinSigner'
  | 'BitcoinWallet'
  | 'bitcoinParseAddress'
>

/** The native network of a network kind. */
export function nativeBitcoinNetwork(
  native: Pick<BitcoinNative, 'BitcoinNetwork'>,
  kind: BitcoinNetworkKind,
): BitcoinNetwork {
  switch (kind) {
    case BITCOIN_NETWORK_KINDS.MAINNET:
      return native.BitcoinNetwork.Mainnet
    case BITCOIN_NETWORK_KINDS.TESTNET:
      return native.BitcoinNetwork.Testnet
    case BITCOIN_NETWORK_KINDS.TESTNET4:
      return native.BitcoinNetwork.Testnet4
    case BITCOIN_NETWORK_KINDS.SIGNET:
      return native.BitcoinNetwork.Signet
    case BITCOIN_NETWORK_KINDS.REGTEST:
      return native.BitcoinNetwork.Regtest
  }
}
