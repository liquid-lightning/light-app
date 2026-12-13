import {
  createAccountRegistry,
  type AccountRegistryDependencies,
} from '../../../accounts/account-registry'
import type { AccountModelState } from '../../../accounts/account-registry/model/account-model'
import type { AccountGroupId } from '../../../accounts/account-registry/model/identifiers'
import type { LiquidChainId } from '../domain/LiquidChain'
import {
  liquidDescriptorWalletAccountAdapter,
  type LiquidDescriptorWalletAccountContext,
  type LiquidDescriptorWalletAccountMetadata,
} from './descriptor-wallet/liquidDescriptorWalletAccountAdapter'

export type EnsureLiquidDescriptorWalletAccountInput = {
  accountGroupId?: AccountGroupId
  accountModel: AccountModelState
  chainId: LiquidChainId
  context: LiquidDescriptorWalletAccountContext
  createdAt?: number
}

export function createLiquidAccountRegistry(dependencies: AccountRegistryDependencies) {
  const accountRegistry = createAccountRegistry({
    ...dependencies,
    accountTypes: [liquidDescriptorWalletAccountAdapter],
  })

  return {
    ensureDescriptorWalletAccount(input: EnsureLiquidDescriptorWalletAccountInput) {
      return accountRegistry.ensureChainAccount<
        LiquidDescriptorWalletAccountContext,
        LiquidDescriptorWalletAccountMetadata
      >({
        accountGroupId: input.accountGroupId,
        accountModel: input.accountModel,
        accountTypeId: liquidDescriptorWalletAccountAdapter.id,
        chainId: input.chainId,
        context: input.context,
        createdAt: input.createdAt,
      })
    },
  }
}
