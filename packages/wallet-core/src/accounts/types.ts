import type { AccountGroupRecord } from './account-registry/model/account-group'
import type { AccountGroupId, WalletId } from './account-registry/model/identifiers'

/** A wallet (one recovery phrase) as the app lists it. */
export type WalletSummary = {
  id: WalletId
  createdAt: number
  /** Added from another recovery phrase, not the device's first one. */
  imported: boolean
  /** The name its next account gets when none is given. */
  nextAccountName: string
  /** How many words its recovery phrase has; null when it has none. */
  phraseWordCount: number | null
}

export type AccountsState = {
  accountGroups: AccountGroupRecord[]
  selectedAccountGroupId: AccountGroupId
  wallets: WalletSummary[]
}

export type SetSelectedAccountInput = {
  accountGroupId: AccountGroupId
}

export type RenameAccountInput = {
  accountGroupId: AccountGroupId
  name: string
}

export type CreateAccountInput = {
  /** The wallet whose next account is derived. */
  walletId: WalletId
  name?: string
}

export type ImportAccountInput = {
  mnemonic: string
  name?: string
}

export type RemoveAccountInput = {
  accountGroupId: AccountGroupId
}

export type RemoveWalletInput = {
  walletId: WalletId
}

/** The app re-authenticates (local auth) before calling; no wallet passphrase exists. */
export type RevealRecoveryPhraseInput = {
  walletId: WalletId
}

export type RecoveryPhrase = {
  phrase: string
}
