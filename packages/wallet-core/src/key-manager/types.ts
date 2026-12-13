import type { AccountModelState } from '../accounts/account-registry/model/account-model'
import type { KeySourceId } from '../accounts/account-registry/model/identifiers'
import type { SecretMaterialKind } from '../accounts/account-registry/model/key-source'
import type { TimestampMs } from '../accounts/account-registry/model/time'

export type SecretMaterialEncoding = 'utf8'

export type SecretMaterialRecord = {
  createdAt: TimestampMs
  encoding: SecretMaterialEncoding
  keySourceId: KeySourceId
  kind: SecretMaterialKind
  updatedAt: TimestampMs
  value: string
}

export type KeyManagerState = {
  accountModel: AccountModelState
  createdAt: TimestampMs
  secretMaterials: Record<KeySourceId, SecretMaterialRecord>
  updatedAt: TimestampMs
  version: 2
}

export type UpdateKeyManagerState = (
  update: (state: KeyManagerState) => KeyManagerState,
) => Promise<KeyManagerState>

export type CreateLocalRootKeyManagerStateInput = {
  createdAt?: TimestampMs
  keySourceId?: KeySourceId
  name?: string
  seedMaterial: string
  source?: 'generated' | 'imported'
}
