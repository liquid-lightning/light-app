import { describe, expect, test } from 'bun:test'

import { createAccountRegistry } from '../../accounts/account-registry'
import { getSelectedAccountGroup } from '../../accounts/account-registry/operations/getSelectedAccountGroup'
import { createLocalRootKeyManagerState } from './local-root'

const dependencies = { clock: { now: () => 1_000 }, crypto: globalThis.crypto }

describe('a local root key manager state', () => {
  test('holds the trimmed seed under its local-root key source with account group 0 selected', () => {
    const state = createLocalRootKeyManagerState({ seedMaterial: '  seed words  ' }, dependencies)
    const [keySource] = Object.values(state.accountModel.keySources)
    const group = getSelectedAccountGroup(state.accountModel)

    expect(keySource?.kind).toBe('local-root')
    expect(state.secretMaterials[keySource!.id]?.value).toBe('seed words')
    expect(group.groupIndex).toBe(0)
    expect(state.createdAt).toBe(1_000)
  })

  test('rejects empty seed material', () => {
    expect(() => createLocalRootKeyManagerState({ seedMaterial: '   ' }, dependencies)).toThrow(
      'Missing seed material',
    )
  })

  test('gives each next account group of its wallet the next group index', () => {
    const state = createLocalRootKeyManagerState({ seedMaterial: 'seed' }, dependencies)
    const registry = createAccountRegistry(dependencies)
    const { walletId } = getSelectedAccountGroup(state.accountModel)

    const second = registry.createNextAccountGroup({ accountModel: state.accountModel, walletId })
    const third = registry.createNextAccountGroup({ accountModel: second.accountModel, walletId })

    expect(second.accountGroup.groupIndex).toBe(1)
    expect(second.accountGroup.name).toBe('Account 2')
    expect(third.accountGroup.groupIndex).toBe(2)
    expect(third.accountModel.wallets[walletId]?.accountGroupIds).toHaveLength(3)
  })
})
