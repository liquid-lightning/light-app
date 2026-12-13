import type { CryptoPort } from '../../../ports'
import type {
  AccountGroupId,
  AddressId,
  ChainAccountId,
  DappSessionId,
  KeySourceId,
  WalletId,
} from '../model/identifiers'

/** The id source of the account model: `CryptoPort.randomUUID`. */
export type AccountModelIdCrypto = Pick<CryptoPort, 'randomUUID'>

export function createAccountGroupId(crypto: AccountModelIdCrypto): AccountGroupId {
  return `account-group:${crypto.randomUUID()}`
}

export function createAddressId(crypto: AccountModelIdCrypto): AddressId {
  return `address:${crypto.randomUUID()}`
}

export function createChainAccountId(crypto: AccountModelIdCrypto): ChainAccountId {
  return `chain-account:${crypto.randomUUID()}`
}

export function createDappSessionId(crypto: AccountModelIdCrypto): DappSessionId {
  return `dapp-session:${crypto.randomUUID()}`
}

export function createKeySourceId(crypto: AccountModelIdCrypto): KeySourceId {
  return `key-source:${crypto.randomUUID()}`
}

export function createWalletId(crypto: AccountModelIdCrypto): WalletId {
  return `wallet:${crypto.randomUUID()}`
}
