import type { DappTransportSessionRef } from '../../dapps/contract'
import type { Clock } from '../../ports'
import {
  createAccountTypeRegistry,
  type AccountTypeRegistry,
} from './account-types/AccountTypeRegistry'
import type { RegisteredAccountTypeAdapter } from './adapters/AccountTypeAdapter'
import type { AccountModelIdCrypto } from './ids/createAccountModelId'
import type { AccountModelState } from './model/account-model'
import type { ChainAccountMetadata, ChainAccountTypeId } from './model/account-type'
import type { DappSessionChainScope } from './model/dapp-session'
import type {
  AccountGroupId,
  AccountIdentifier,
  ChainId,
  DappSessionId,
  KeySourceId,
} from './model/identifiers'
import { addDappSessionChain } from './operations/addDappSessionChain'
import {
  createLocalRootAccountModel,
  type CreateLocalRootAccountModelInput,
} from './operations/createLocalRootAccountModel'
import {
  createNextAccountGroup,
  type CreateNextAccountGroupInput,
} from './operations/createNextAccountGroup'
import {
  ensureChainAccount,
  type EnsureChainAccountInput,
  type EnsureChainAccountResult,
} from './operations/ensureChainAccount'
import { extendDappSession } from './operations/extendDappSession'
import { findDappSession } from './operations/findDappSession'
import { getSelectedAccountGroup } from './operations/getSelectedAccountGroup'
import { getWalletByKeySource } from './operations/getWalletByKeySource'
import { grantDappSession, type GrantDappSessionInput } from './operations/grantDappSession'
import { importSeedWallet, type ImportSeedWalletInput } from './operations/importSeedWallet'
import { removeAccountGroup, type RemoveAccountGroupInput } from './operations/removeAccountGroup'
import { removeExpiredDappSessions } from './operations/removeExpiredDappSessions'
import { removeWallet, type RemoveWalletInput } from './operations/removeWallet'
import { resolveChainAccount } from './operations/resolveChainAccount'
import { revokeAccountFromDappSession } from './operations/revokeAccountFromDappSession'
import { revokeDappSession } from './operations/revokeDappSession'
import { setDappSessionMethodPolicy } from './operations/setDappSessionMethodPolicy'

/** The ports every account-model write needs: timestamps and ids. */
export type AccountRegistryDependencies = {
  clock: Clock
  crypto: AccountModelIdCrypto
}

export type AccountRegistryInput = AccountRegistryDependencies & {
  accountTypes?: RegisteredAccountTypeAdapter[]
}

/** An operation input with its ports injected by the registry and its timestamp defaulting to `clock.now()`. */
type RegistryInput<TInput, TTimestamp extends keyof TInput> = Omit<
  TInput,
  'accountTypes' | 'crypto' | TTimestamp
> &
  Partial<Pick<TInput, TTimestamp>>

export type EnsureRegisteredChainAccountInput<TContext extends object = object> = RegistryInput<
  EnsureChainAccountInput<TContext>,
  'createdAt'
>

export class AccountRegistry {
  private readonly accountTypes: AccountTypeRegistry
  private readonly clock: Clock
  private readonly crypto: AccountModelIdCrypto

  constructor(input: AccountRegistryInput) {
    this.accountTypes = createAccountTypeRegistry(input.accountTypes)
    this.clock = input.clock
    this.crypto = input.crypto
  }

  addDappSessionChain(input: {
    accountModel: AccountModelState
    chainId: ChainId
    scope: DappSessionChainScope
    sessionId: DappSessionId
    updatedAt?: number
  }) {
    return addDappSessionChain({ ...input, updatedAt: input.updatedAt ?? this.clock.now() })
  }

  createLocalRootAccountModel(
    input: RegistryInput<CreateLocalRootAccountModelInput, 'createdAt'> = {},
  ) {
    return createLocalRootAccountModel({
      ...input,
      createdAt: input.createdAt ?? this.clock.now(),
      crypto: this.crypto,
    })
  }

  createNextAccountGroup(input: RegistryInput<CreateNextAccountGroupInput, 'createdAt'>) {
    return createNextAccountGroup({
      ...input,
      createdAt: input.createdAt ?? this.clock.now(),
      crypto: this.crypto,
    })
  }

  ensureChainAccount<TContext extends object, TMetadata extends ChainAccountMetadata>(
    input: EnsureRegisteredChainAccountInput<TContext>,
  ): EnsureChainAccountResult<TMetadata> {
    return ensureChainAccount<TContext, TMetadata>({
      ...input,
      accountTypes: this.accountTypes,
      createdAt: input.createdAt ?? this.clock.now(),
      crypto: this.crypto,
    })
  }

  extendDappSession(input: {
    accountModel: AccountModelState
    expiresAt: number
    sessionId: DappSessionId
    updatedAt?: number
  }) {
    return extendDappSession({ ...input, updatedAt: input.updatedAt ?? this.clock.now() })
  }

  findDappSession(accountModel: AccountModelState, ref: DappTransportSessionRef) {
    return findDappSession(accountModel, ref)
  }

  getSelectedAccountGroup(accountModel: AccountModelState) {
    return getSelectedAccountGroup(accountModel)
  }

  getWalletByKeySource(accountModel: AccountModelState, keySourceId: KeySourceId) {
    return getWalletByKeySource(accountModel, keySourceId)
  }

  grantDappSession(input: RegistryInput<GrantDappSessionInput, 'createdAt'>) {
    return grantDappSession({
      ...input,
      createdAt: input.createdAt ?? this.clock.now(),
      crypto: this.crypto,
    })
  }

  importSeedWallet(input: RegistryInput<ImportSeedWalletInput, 'createdAt'>) {
    return importSeedWallet({
      ...input,
      createdAt: input.createdAt ?? this.clock.now(),
      crypto: this.crypto,
    })
  }

  removeAccountGroup(input: RegistryInput<RemoveAccountGroupInput, 'updatedAt'>) {
    return removeAccountGroup({ ...input, updatedAt: input.updatedAt ?? this.clock.now() })
  }

  removeExpiredDappSessions(accountModel: AccountModelState, now: number = this.clock.now()) {
    return removeExpiredDappSessions(accountModel, now)
  }

  removeWallet(input: RegistryInput<RemoveWalletInput, 'updatedAt'>) {
    return removeWallet({ ...input, updatedAt: input.updatedAt ?? this.clock.now() })
  }

  resolveChainAccount(input: {
    accountGroupId?: AccountGroupId
    accountIdentifier?: AccountIdentifier
    accountModel: AccountModelState
    accountTypeId?: ChainAccountTypeId
    chainGroupId?: string
    chainId: ChainId
  }) {
    return resolveChainAccount(input)
  }

  revokeAccountFromDappSession(input: {
    accountGroupId: AccountGroupId
    accountModel: AccountModelState
    sessionId: DappSessionId
    updatedAt?: number
  }) {
    return revokeAccountFromDappSession({
      ...input,
      updatedAt: input.updatedAt ?? this.clock.now(),
    })
  }

  revokeDappSession(input: {
    accountModel: AccountModelState
    sessionId: DappSessionId
    updatedAt?: number
  }) {
    return revokeDappSession({ ...input, updatedAt: input.updatedAt ?? this.clock.now() })
  }

  setDappSessionMethodPolicy(input: {
    accountModel: AccountModelState
    preApproved: Record<string, readonly string[]>
    sessionId: DappSessionId
    updatedAt?: number
  }) {
    return setDappSessionMethodPolicy({
      ...input,
      updatedAt: input.updatedAt ?? this.clock.now(),
    })
  }
}
