import { BIP122_NAMESPACE } from './bip122'

/**
 * The dapp methods of Bitcoin chains: the WalletConnect `bip122` namespace as Reown defines it
 * (https://docs.reown.com/advanced/multichain/rpc-reference/bitcoin-rpc). An account is the BIP-84
 * account `m/84'/coin'/N'`, known to dapps by its first external address (`…/0/0`).
 */

export const BITCOIN_MAINNET_CHAIN_REFERENCE = '000000000019d6689c085ae165831e93'
export const BITCOIN_TESTNET_CHAIN_REFERENCE = '000000000933ea01ad0ee984209779ba'
export const BITCOIN_TESTNET4_CHAIN_REFERENCE = '00000000da84f2bafbbc53dee25a72ae'
export const BITCOIN_SIGNET_CHAIN_REFERENCE = '00000008819873e925422c1ff0f99f7c'
export const BITCOIN_REGTEST_CHAIN_REFERENCE = '0f9188f13cb7b2c71f2a335e3a4fc328'

export const BITCOIN_MAINNET_CHAIN_ID =
  `${BIP122_NAMESPACE}:${BITCOIN_MAINNET_CHAIN_REFERENCE}` as const
/** testnet3. */
export const BITCOIN_TESTNET_CHAIN_ID =
  `${BIP122_NAMESPACE}:${BITCOIN_TESTNET_CHAIN_REFERENCE}` as const
export const BITCOIN_TESTNET4_CHAIN_ID =
  `${BIP122_NAMESPACE}:${BITCOIN_TESTNET4_CHAIN_REFERENCE}` as const
/**
 * Every signet (BIP-325), the default one and any custom one: they all share this genesis block
 * whatever their challenge, so the chain id cannot tell them apart.
 */
export const BITCOIN_SIGNET_CHAIN_ID =
  `${BIP122_NAMESPACE}:${BITCOIN_SIGNET_CHAIN_REFERENCE}` as const
export const BITCOIN_REGTEST_CHAIN_ID =
  `${BIP122_NAMESPACE}:${BITCOIN_REGTEST_CHAIN_REFERENCE}` as const

export const BITCOIN_WALLET_RPC_METHODS = {
  GET_ACCOUNT_ADDRESSES: 'getAccountAddresses',
  SEND_TRANSFER: 'sendTransfer',
  SIGN_MESSAGE: 'signMessage',
  SIGN_PSBT: 'signPsbt',
} as const

export type BitcoinWalletRpcMethod =
  (typeof BITCOIN_WALLET_RPC_METHODS)[keyof typeof BITCOIN_WALLET_RPC_METHODS]

/**
 * Sent after a session is approved and whenever the account's addresses change; its params are
 * a `getAccountAddresses` result.
 */
export const BITCOIN_ADDRESSES_CHANGED_EVENT = 'bip122_addressesChanged'

export const BITCOIN_ADDRESS_INTENTIONS = {
  ORDINAL: 'ordinal',
  PAYMENT: 'payment',
} as const

export type BitcoinAddressIntention =
  (typeof BITCOIN_ADDRESS_INTENTIONS)[keyof typeof BITCOIN_ADDRESS_INTENTIONS]

export type BitcoinGetAccountAddressesParams = {
  /** The account's first external address. */
  account: string
  /** Only the addresses of these intentions. */
  intentions?: string[]
}

export type BitcoinAccountAddress = {
  address: string
  /** Hex, without 0x. */
  publicKey?: string
  /** Like `m/84'/0'/0'/0/0`. */
  path?: string
  intention?: BitcoinAddressIntention
}

export type BitcoinGetAccountAddressesResult = BitcoinAccountAddress[]

export type BitcoinAddressesChangedParams = BitcoinAccountAddress[]

export type BitcoinSendTransferParams = {
  account: string
  recipientAddress: string
  /** Sats. */
  amount: string
  changeAddress?: string
  /** An OP_RETURN payload: hex without 0x, at most 80 bytes. */
  memo?: string
}

export type BitcoinSendTransferResult = {
  txid: string
}

export type BitcoinSignPsbtInput = {
  /** The address whose key signs the input. */
  address: string
  index: number
  /** The sighash types the signature may commit with; `[1]` (ALL) by default. */
  sighashTypes?: number[]
}

export type BitcoinSignPsbtParams = {
  account: string
  /** Base64. */
  psbt: string
  signInputs: BitcoinSignPsbtInput[]
  /** Finalize and broadcast once signed; false by default. */
  broadcast?: boolean
}

export type BitcoinSignPsbtResult = {
  /** Base64. */
  psbt: string
  /** Set when the transaction was broadcast. */
  txid?: string
}

export const BITCOIN_SIGN_MESSAGE_PROTOCOLS = {
  BIP322: 'bip322',
  ECDSA: 'ecdsa',
} as const

export type BitcoinSignMessageProtocol =
  (typeof BITCOIN_SIGN_MESSAGE_PROTOCOLS)[keyof typeof BITCOIN_SIGN_MESSAGE_PROTOCOLS]

export type BitcoinSignMessageParams = {
  account: string
  message: string
  /** The address whose key signs; the account's first external address by default. */
  address?: string
  /** `ecdsa` by default. */
  protocol?: BitcoinSignMessageProtocol
}

export type BitcoinSignMessageResult = {
  address: string
  /** Hex, without 0x: BIP-137 (65 bytes) for `ecdsa`, the BIP-322 simple witness for `bip322`. */
  signature: string
  messageHash?: string
}
