import type { AccountGroupRecord, AccountsState, WalletId } from '@repo/wallet-core'

export type WalletEntry = {
  walletId: WalletId
  /** The wallet's place among the device's wallets, from 1, first created first. */
  number: number
  accountGroups: AccountGroupRecord[]
  isImported: boolean
}

/** The device's wallets (one recovery phrase each), each with the accounts derived from it. */
export function listWallets({ accountGroups, wallets }: AccountsState): WalletEntry[] {
  return [...wallets]
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
    .map((wallet, index) => ({
      walletId: wallet.id,
      number: index + 1,
      accountGroups: accountGroups.filter(group => group.walletId === wallet.id),
      isImported: wallet.imported,
    }))
}
