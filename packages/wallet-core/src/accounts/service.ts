import { LIQUID_WALLET_DESCRIPTOR_CHANGED_EVENT } from '../chains/liquid/domain/LiquidRpc'
import { keyManagerSecretMaterial } from '../key-manager/secret-material'
import { addImportedSeedToKeyManagerState } from '../key-manager/state/import-seed'
import { removeWalletFromKeyManagerState } from '../key-manager/state/remove-wallet'
import type { KeyManagerStore } from '../key-manager/storage/keyManagerStore'
import type { WalletEvents } from '../ports'
import { createAccountRegistry, type AccountRegistryDependencies } from './account-registry'
import type { AccountModelState } from './account-registry/model/account-model'
import type { AccountGroupId } from './account-registry/model/identifiers'
import { getSelectedAccountGroup } from './account-registry/operations/getSelectedAccountGroup'
import type {
  AccountsState,
  CreateAccountInput,
  ImportAccountInput,
  RecoveryPhrase,
  RemoveAccountInput,
  RemoveWalletInput,
  RenameAccountInput,
  RevealRecoveryPhraseInput,
  SetSelectedAccountInput,
} from './types'

export type AccountsServiceDependencies = AccountRegistryDependencies & {
  events: WalletEvents
  keyManager: Pick<KeyManagerStore, 'getUnlockedState' | 'updateUnlockedState'>
  /** Drops the cached portfolio of a removed account group. */
  purgeAccountPortfolio: (accountGroupId: AccountGroupId) => Promise<void>
}

/** Account-model operations of the unlocked wallet (was the extension's internal accounts RPC). */
export type AccountsService = {
  getState: () => AccountsState
  /** Emits `accountsChanged` and the Liquid descriptor change. */
  setSelected: (input: SetSelectedAccountInput) => Promise<AccountsState>
  rename: (input: RenameAccountInput) => Promise<AccountsState>
  /** Adds the next account group of the selected wallet and selects it. */
  createAccount: (input?: CreateAccountInput) => Promise<AccountsState>
  /** Adds a wallet for a valid 12-word phrase (stored normalized) and selects it. */
  importAccount: (input: ImportAccountInput) => Promise<AccountsState>
  removeAccount: (input: RemoveAccountInput) => Promise<AccountsState>
  /** Removes the wallet, its account groups and its secret. */
  removeWallet: (input: RemoveWalletInput) => Promise<AccountsState>
  /** The app re-authenticates the user (local auth) before calling. */
  revealRecoveryPhrase: (input: RevealRecoveryPhraseInput) => RecoveryPhrase
}

function readAccountsState(model: AccountModelState): AccountsState {
  return {
    accountGroups: Object.values(model.accountGroups),
    selectedAccountGroupId: getSelectedAccountGroup(model).id,
  }
}

export function createAccountsService(dependencies: AccountsServiceDependencies): AccountsService {
  const { clock, events, keyManager, purgeAccountPortfolio } = dependencies
  const registryDependencies: AccountRegistryDependencies = {
    clock,
    crypto: dependencies.crypto,
  }
  const accountRegistry = createAccountRegistry(registryDependencies)

  const emitAccountsChanged = (sessionsBefore?: number, sessionsAfter?: number): void => {
    events.emit('accountsChanged')
    events.emit(LIQUID_WALLET_DESCRIPTOR_CHANGED_EVENT)

    if (
      sessionsBefore !== undefined &&
      sessionsAfter !== undefined &&
      sessionsAfter < sessionsBefore
    ) {
      events.emit('wallet_sessionChanged')
    }
  }

  const requireAccountGroup = (accountGroupId: AccountGroupId): void => {
    if (!keyManager.getUnlockedState().accountModel.accountGroups[accountGroupId]) {
      throw new Error(`Unknown account group: ${accountGroupId}`)
    }
  }

  return {
    getState(): AccountsState {
      return readAccountsState(keyManager.getUnlockedState().accountModel)
    },

    async setSelected({ accountGroupId }: SetSelectedAccountInput): Promise<AccountsState> {
      requireAccountGroup(accountGroupId)

      const next = await keyManager.updateUnlockedState(current => ({
        ...current,
        accountModel: { ...current.accountModel, selectedAccountGroupId: accountGroupId },
      }))

      emitAccountsChanged()

      return readAccountsState(next.accountModel)
    },

    async rename({ accountGroupId, name }: RenameAccountInput): Promise<AccountsState> {
      const trimmed = name.trim()

      if (!trimmed) throw new Error('Account name cannot be empty.')

      requireAccountGroup(accountGroupId)

      const now = clock.now()
      const next = await keyManager.updateUnlockedState(current => ({
        ...current,
        accountModel: {
          ...current.accountModel,
          accountGroups: {
            ...current.accountModel.accountGroups,
            [accountGroupId]: {
              ...current.accountModel.accountGroups[accountGroupId],
              name: trimmed,
              updatedAt: now,
            },
          },
          updatedAt: now,
        },
      }))

      return readAccountsState(next.accountModel)
    },

    async createAccount({ name }: CreateAccountInput = {}): Promise<AccountsState> {
      const next = await keyManager.updateUnlockedState(current => {
        const selectedGroup = getSelectedAccountGroup(current.accountModel)
        const { accountGroup, accountModel } = accountRegistry.createNextAccountGroup({
          accountModel: current.accountModel,
          name,
          walletId: selectedGroup.walletId,
        })

        return {
          ...current,
          accountModel: { ...accountModel, selectedAccountGroupId: accountGroup.id },
        }
      })

      emitAccountsChanged()

      return readAccountsState(next.accountModel)
    },

    async importAccount({ mnemonic, name }: ImportAccountInput): Promise<AccountsState> {
      if (!keyManagerSecretMaterial.isValidMnemonic(mnemonic)) {
        throw new Error('Enter a valid 12-word recovery phrase.')
      }

      const seedMaterial = keyManagerSecretMaterial.normalizeMnemonic(mnemonic)
      const next = await keyManager.updateUnlockedState(current =>
        addImportedSeedToKeyManagerState(current, { name, seedMaterial }, registryDependencies),
      )

      emitAccountsChanged()

      return readAccountsState(next.accountModel)
    },

    async removeAccount({ accountGroupId }: RemoveAccountInput): Promise<AccountsState> {
      const sessionsBefore = Object.keys(
        keyManager.getUnlockedState().accountModel.dappSessions,
      ).length

      const next = await keyManager.updateUnlockedState(current => {
        const { accountModel } = accountRegistry.removeAccountGroup({
          accountGroupId,
          accountModel: current.accountModel,
        })

        return { ...current, accountModel }
      })

      await purgeAccountPortfolio(accountGroupId)

      emitAccountsChanged(sessionsBefore, Object.keys(next.accountModel.dappSessions).length)

      return readAccountsState(next.accountModel)
    },

    async removeWallet({ walletId }: RemoveWalletInput): Promise<AccountsState> {
      const stateBefore = keyManager.getUnlockedState()
      const wallet = stateBefore.accountModel.wallets[walletId]

      if (!wallet) {
        throw new Error(`Unknown wallet: ${walletId}`)
      }

      const removedAccountGroupIds = wallet.accountGroupIds
      const sessionsBefore = Object.keys(stateBefore.accountModel.dappSessions).length

      const next = await keyManager.updateUnlockedState(current =>
        removeWalletFromKeyManagerState(current, { walletId }, registryDependencies),
      )

      await Promise.all(removedAccountGroupIds.map(id => purgeAccountPortfolio(id)))

      emitAccountsChanged(sessionsBefore, Object.keys(next.accountModel.dappSessions).length)

      return readAccountsState(next.accountModel)
    },

    revealRecoveryPhrase({ accountGroupId }: RevealRecoveryPhraseInput): RecoveryPhrase {
      const state = keyManager.getUnlockedState()
      const group = state.accountModel.accountGroups[accountGroupId]

      if (!group) throw new Error(`Unknown account group: ${accountGroupId}`)

      const wallet = state.accountModel.wallets[group.walletId]
      const secret = wallet ? state.secretMaterials[wallet.keySourceId] : undefined

      if (!secret || (secret.kind !== 'seed' && secret.kind !== 'mnemonic')) {
        throw new Error('This account has no revealable recovery phrase.')
      }

      return { phrase: secret.value }
    },
  }
}
