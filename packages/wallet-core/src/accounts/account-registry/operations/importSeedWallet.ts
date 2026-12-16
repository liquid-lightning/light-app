import {
  type AccountModelIdCrypto,
  createAccountGroupId,
  createKeySourceId,
  createWalletId,
} from '../ids/createAccountModelId'
import type { AccountGroupRecord } from '../model/account-group'
import type { AccountModelState } from '../model/account-model'
import type { AccountGroupId, KeySourceId, WalletId } from '../model/identifiers'
import type { KeySourceRecord } from '../model/key-source'
import type { WalletRecord } from '../model/wallet'

export type ImportSeedWalletInput = {
  accountModel: AccountModelState
  createdAt: number
  crypto: AccountModelIdCrypto
  keySourceId?: KeySourceId
  name?: string
}

export type ImportSeedWalletResult = {
  accountGroupId: AccountGroupId
  accountModel: AccountModelState
  keySourceId: KeySourceId
  walletId: WalletId
}

export function importSeedWallet(input: ImportSeedWalletInput): ImportSeedWalletResult {
  const now = input.createdAt
  const keySourceId = input.keySourceId ?? createKeySourceId(input.crypto)
  const walletId = createWalletId(input.crypto)
  const accountGroupId = createAccountGroupId(input.crypto)
  const name = input.name ?? 'Imported account'

  const keySource: KeySourceRecord = {
    createdAt: now,
    id: keySourceId,
    kind: 'imported-mnemonic',
    material: { kind: 'seed', storage: 'encrypted-vault' },
    metadata: { source: 'imported' },
    name,
    updatedAt: now,
  }

  const wallet: WalletRecord = {
    accountGroupIds: [accountGroupId],
    createdAt: now,
    id: walletId,
    keySourceId,
    kind: 'entropy',
    metadata: { source: 'imported' },
    name,
    updatedAt: now,
  }

  const accountGroup: AccountGroupRecord = {
    chainAccountIds: [],
    createdAt: now,
    groupIndex: 0,
    id: accountGroupId,
    kind: 'multichain',
    metadata: { imported: true, source: 'imported' },
    name,
    updatedAt: now,
    walletId,
  }

  return {
    accountGroupId,
    accountModel: {
      ...input.accountModel,
      accountGroups: {
        ...input.accountModel.accountGroups,
        [accountGroupId]: accountGroup,
      },
      keySources: {
        ...input.accountModel.keySources,
        [keySourceId]: keySource,
      },
      updatedAt: now,
      wallets: {
        ...input.accountModel.wallets,
        [walletId]: wallet,
      },
    },
    keySourceId,
    walletId,
  }
}
