import {
  createAccountRegistry,
  type AccountRegistryDependencies,
} from '../../accounts/account-registry'
import type { KeyManagerState } from '../types'

export type AddImportedSeedInput = {
  createdAt?: number
  name?: string
  seedMaterial: string
}

export function addImportedSeedToKeyManagerState(
  state: KeyManagerState,
  input: AddImportedSeedInput,
  dependencies: AccountRegistryDependencies,
): KeyManagerState {
  const seedMaterial = input.seedMaterial.trim()

  if (!seedMaterial) {
    throw new Error('Missing seed material')
  }

  const now = input.createdAt ?? dependencies.clock.now()
  const accountRegistry = createAccountRegistry(dependencies)
  const { accountGroupId, accountModel, keySourceId } = accountRegistry.importSeedWallet({
    accountModel: state.accountModel,
    createdAt: now,
    name: input.name,
  })

  return {
    ...state,
    accountModel: {
      ...accountModel,
      selectedAccountGroupId: accountGroupId,
    },
    secretMaterials: {
      ...state.secretMaterials,
      [keySourceId]: {
        createdAt: now,
        encoding: 'utf8',
        keySourceId,
        kind: 'seed',
        updatedAt: now,
        value: seedMaterial,
      },
    },
    updatedAt: now,
  }
}
