import { type DappAccountScope, resolveScopedDappAccount } from '../../../dapps/dappAccountScope'
import type { KeyManagerState, UpdateKeyManagerState } from '../../../key-manager/types'
import type { LiquidChainRecord } from '../chains/LiquidChainRecord'
import type { LiquidWalletAccount, LiquidWalletBackend } from './backends/LiquidWalletBackend'

/** The address a dapp knows an account by: its confidential address at index 0. */
const DAPP_ACCOUNT_ADDRESS_INDEX = 0

export type LiquidDappAccountResolution = {
  accountScope?: DappAccountScope
  chain: LiquidChainRecord
  keyManagerState: KeyManagerState
  updateKeyManagerState?: UpdateKeyManagerState
  walletBackend: LiquidWalletBackend
}

/** The account's address a dapp knows it by, per the bip122 CAIP-10 profile. */
export function liquidDappAccountAddress(
  walletBackend: Pick<LiquidWalletBackend, 'getAddress'>,
  account: LiquidWalletAccount,
): string {
  return walletBackend.getAddress(account, DAPP_ACCOUNT_ADDRESS_INDEX).address
}

/**
 * The account a request runs on: the wallet's own (no scope), or, for a dapp, the one it names
 * (by CAIP-10 account id or address) or else its default. A dapp sees the account by its CAIP-10
 * id.
 */
export async function resolveDappAccount(
  context: LiquidDappAccountResolution,
  requestedAccount?: string,
): Promise<LiquidWalletAccount> {
  const { accountScope, chain, keyManagerState, updateKeyManagerState, walletBackend } = context

  if (!accountScope) {
    return walletBackend.resolveAccount({ chain, keyManagerState, updateKeyManagerState })
  }

  const { account, accountIdentifier } = await resolveScopedDappAccount(
    accountScope,
    requestedAccount,
    chain.id,
    target =>
      walletBackend.resolveAccount({
        accountGroupId: target.accountGroupId,
        accountGroupIndex: target.accountGroupIndex,
        chain,
        keySourceId: target.keySourceId,
        keyManagerState,
        updateKeyManagerState,
      }),
    resolved => liquidDappAccountAddress(walletBackend, resolved),
  )

  return { ...account, accountIdentifier }
}
