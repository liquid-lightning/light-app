import type { AccountGroupRecord } from '../../../accounts/account-registry/model/account-group'
import type { AccountGroupId } from '../../../accounts/account-registry/model/identifiers'
import { getSelectedAccountGroup } from '../../../accounts/account-registry/operations/getSelectedAccountGroup'
import type { KeyManagerStore } from '../../../key-manager/storage/keyManagerStore'
import type { SecureChainStore } from '../../chain-store/secureChainStore'
import type { ResolveLiquidWalletAccountInput } from '../application/backends/LiquidWalletBackend'
import type { LiquidChainRecord } from '../chains/LiquidChainRecord'
import { resolveUnlockedLiquidChain } from '../chains/resolveLiquidChain'
import type { LiquidChainGroup } from '../contract'
import { parseLiquidChainId } from '../domain/validation'

export type SelectedLiquidAccount = {
  accountGroupId: string
  chainId: string
  input: ResolveLiquidWalletAccountInput
}

/** The unlocked wallet's Liquid accounts (was the extension's `liquidAccounts` background). */
export type LiquidAccounts = {
  /** The selected account group on the selected Liquid chain. Rejects while locked. */
  selected: () => Promise<SelectedLiquidAccount>
  /** The CAIP-10 account ids of `accountGroupIds` on the Liquid chain `chainId`, in that order. */
  dappAccountIdsOf: (chainId: string, accountGroupIds: readonly string[]) => Promise<string[]>
  /** The wallet input of `accountGroupId` on `chain`; null for an unknown account group. Unlocked only. */
  inputOf: (
    accountGroupId: AccountGroupId,
    chain: LiquidChainRecord,
  ) => ResolveLiquidWalletAccountInput | null
}

export type LiquidAccountsDependencies = {
  chainGroup: LiquidChainGroup
  chainStore: SecureChainStore
  keyManager: Pick<KeyManagerStore, 'getUnlockedState' | 'updateUnlockedState'>
}

export function createLiquidAccounts({
  chainGroup,
  chainStore,
  keyManager,
}: LiquidAccountsDependencies): LiquidAccounts {
  const chainSource = { builtInChains: chainGroup.chains, chainStore }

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

    async selected() {
      const chainStoreState = await chainStore.getUnlockedChainStoreState()
      const chainId = chainStoreState.selectedChainIds[chainGroup.id] ?? chainGroup.chains[0]?.id

      if (chainId === undefined) throw new Error('The Liquid chain group has no chain.')

      const chain = await resolveUnlockedLiquidChain(chainSource, parseLiquidChainId(chainId))
      const group = getSelectedAccountGroup(keyManager.getUnlockedState().accountModel)

      return { accountGroupId: group.id, chainId: chain.id, input: inputFor(group, chain) }
    },

    async dappAccountIdsOf(chainId, accountGroupIds) {
      const chain = await resolveUnlockedLiquidChain(chainSource, parseLiquidChainId(chainId))
      const groups = Object.values(keyManager.getUnlockedState().accountModel.accountGroups)
      const accountIds: string[] = []

      for (const accountGroupId of accountGroupIds) {
        const group = groups.find(candidate => candidate.id === accountGroupId)

        if (!group) continue

        // One at a time: each resolution may update the key manager state.
        accountIds.push(
          await chainGroup.accountRuntime.resolveDappAccountId(inputFor(group, chain)),
        )
      }

      return accountIds
    },
  }
}
