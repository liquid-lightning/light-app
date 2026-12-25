import type { AccountGroupRecord, AccountsState, WalletId } from '@repo/wallet-core'

/** A recovery phrase on the device: what the app calls "Phrase 1". */
export type WalletEntry = {
  walletId: WalletId
  /** The phrase's place among the device's phrases, from 1, first created first. */
  number: number
  accountGroups: AccountGroupRecord[]
  isImported: boolean
  /** The name its next account gets when none is given. */
  nextAccountName: string
  /** How many words the phrase has, known before it is shown. */
  phraseWordCount: number | null
}

/** The device's wallets (one recovery phrase each), each with the accounts derived from it. */
export function listWallets({ accountGroups, wallets }: AccountsState): WalletEntry[] {
  return [...wallets]
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
    .map((wallet, index) => ({
      walletId: wallet.id,
      number: index + 1,
      // By number: a removed account added back returns to its place.
      accountGroups: accountGroups
        .filter(group => group.walletId === wallet.id)
        .sort((a, b) => (a.groupIndex ?? 0) - (b.groupIndex ?? 0)),
      isImported: wallet.imported,
      nextAccountName: wallet.nextAccountName,
      phraseWordCount: wallet.phraseWordCount,
    }))
}
