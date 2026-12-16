import {
  createAccountRegistry,
  type AccountRegistryDependencies,
} from '../../accounts/account-registry'
import type { WalletId } from '../../accounts/account-registry/model/identifiers'
import type { KeyManagerState } from '../types'

export type RemoveWalletInput = {
  updatedAt?: number
  walletId: WalletId
}

export function removeWalletFromKeyManagerState(
  state: KeyManagerState,
  input: RemoveWalletInput,
  dependencies: AccountRegistryDependencies,
): KeyManagerState {
  const now = input.updatedAt ?? dependencies.clock.now()
  const accountRegistry = createAccountRegistry(dependencies)
  const { accountModel, keySourceId } = accountRegistry.removeWallet({
    accountModel: state.accountModel,
    updatedAt: now,
    walletId: input.walletId,
  })

  const secretMaterials = { ...state.secretMaterials }
  delete secretMaterials[keySourceId]

  return {
    ...state,
    accountModel,
    secretMaterials,
    updatedAt: now,
  }
}
