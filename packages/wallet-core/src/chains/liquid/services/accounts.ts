import type { AccountGroupRecord } from '../../../accounts/account-registry/model/account-group'
import type { AccountGroupId } from '../../../accounts/account-registry/model/identifiers'
import type { KeyManagerStore } from '../../../key-manager/storage/keyManagerStore'
import type { ResolveLiquidWalletAccountInput } from '../application/backends/LiquidWalletBackend'
import type { LiquidChainRecord } from '../chains/LiquidChainRecord'
import type { LiquidAccountRuntime } from '../contract'

/** The unlocked wallet's Liquid accounts (was the extension's `liquidAccounts` background). */
export type LiquidAccounts = {
  /** The CAIP-10 account ids of `accountGroupIds` on `chain`, in that order. */
  dappAccountIdsOf: (
    chain: LiquidChainRecord,
    accountGroupIds: readonly AccountGroupId[],
  ) => Promise<string[]>
  /** The wallet input of `accountGroupId` on `chain`; null for an unknown account group. Unlocked only. */
  inputOf: (
    accountGroupId: AccountGroupId,
    chain: LiquidChainRecord,
  ) => ResolveLiquidWalletAccountInput | null
}

export type LiquidAccountsDependencies = {
  keyManager: Pick<KeyManagerStore, 'getUnlockedState' | 'updateUnlockedState'>
  runtime: Pick<LiquidAccountRuntime, 'resolveDappAccountId'>
}

export function createLiquidAccounts({
  keyManager,
  runtime,
}: LiquidAccountsDependencies): LiquidAccounts {
  const inputFor = (
    group: AccountGroupRecord,
    chain: LiquidChainRecord,
  ): ResolveLiquidWalletAccountInput => {
    const keyManagerState = keyManager.getUnlockedState()

    return {
      accountGroupId: group.id,
      accountGroupIndex: group.groupIndex ?? 0,
      chain,
      keyManagerState,
      keySourceId: keyManagerState.accountModel.wallets[group.walletId]?.keySourceId,
      updateKeyManagerState: keyManager.updateUnlockedState,
    }
  }

  return {
    inputOf(accountGroupId, chain) {
      const group = keyManager.getUnlockedState().accountModel.accountGroups[accountGroupId]

      return group ? inputFor(group, chain) : null
    },

    async dappAccountIdsOf(chain, accountGroupIds) {
      const groups = Object.values(keyManager.getUnlockedState().accountModel.accountGroups)
      const accountIds: string[] = []

      for (const accountGroupId of accountGroupIds) {
        const group = groups.find(candidate => candidate.id === accountGroupId)

        if (!group) continue

        // One at a time: each resolution may update the key manager state.
        accountIds.push(await runtime.resolveDappAccountId(inputFor(group, chain)))
      }

      return accountIds
    },
  }
}
