import { describe, expect, test } from 'bun:test'

import { createLocalRootKeyManagerState } from '../key-manager/state/local-root'
import type { KeyManagerState } from '../key-manager/types'
import type { WalletEventName } from '../ports'
import type { AccountGroupId } from './account-registry/model/identifiers'
import { RecoveryPhraseExistsError } from './errors'
import { createAccountsService } from './service'
import type { WalletSummary } from './types'

const LOCAL_PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const IMPORTED_PHRASE =
  'legal winner thank year wave sausage worth useful legal winner thank yellow'

function setup() {
  const clock = { now: () => 1_000 }
  const crypto = globalThis.crypto
  let state: KeyManagerState = createLocalRootKeyManagerState(
    { seedMaterial: LOCAL_PHRASE },
    { clock, crypto },
  )
  const emitted: WalletEventName[] = []
  const purged: AccountGroupId[] = []
  const service = createAccountsService({
    clock,
    crypto,
    events: {
      emit: event => {
        emitted.push(event)
      },
      on: () => () => {},
    },
    keyManager: {
      getUnlockedState: () => state,
      updateUnlockedState: async update => {
        state = update(state)

        return state
      },
    },
    purgeAccount: async accountGroupId => {
      purged.push(accountGroupId)
    },
  })
  const localGroupId = service.getState().selectedAccountGroupId

  return { emitted, getKeyManagerState: () => state, localGroupId, purged, service }
}

describe('the accounts service', () => {
  test('imports a seed as a new wallet, stores the normalized phrase and selects it', async () => {
    const { getKeyManagerState, localGroupId, service } = setup()

    const accounts = await service.importAccount({
      mnemonic: `  ${IMPORTED_PHRASE.toUpperCase().replaceAll(' ', '   ')} `,
      name: 'Savings',
    })
    const { accountModel, secretMaterials } = getKeyManagerState()
    const importedGroup = accountModel.accountGroups[accounts.selectedAccountGroupId]!
    const importedWallet = accountModel.wallets[importedGroup.walletId]!

    expect(accounts.selectedAccountGroupId).not.toBe(localGroupId)
    expect(accounts.accountGroups).toHaveLength(2)
    expect(accounts.wallets.map(({ id, imported }) => ({ id, imported }))).toEqual([
      { id: accountModel.accountGroups[localGroupId]!.walletId, imported: false },
      { id: importedWallet.id, imported: true },
    ])
    expect(Object.keys(accountModel.wallets)).toHaveLength(2)
    expect(importedWallet.name).toBe('Savings')
    expect(accountModel.keySources[importedWallet.keySourceId]?.kind).toBe('imported-mnemonic')
    expect(secretMaterials[importedWallet.keySourceId]?.value).toBe(IMPORTED_PHRASE)
  })

  test('refuses an invalid recovery phrase', async () => {
    const { service } = setup()

    const error = await service
      .importAccount({ mnemonic: 'abandon abandon' })
      .catch((reason: unknown) => reason)

    expect(error).toHaveProperty('message', 'Enter a valid 12- or 24-word recovery phrase.')
  })

  test('refuses a phrase the device already has, naming its wallet', async () => {
    const { getKeyManagerState, localGroupId, service } = setup()
    const { accountModel } = getKeyManagerState()

    const createdAgain = await service
      .importAccount({ mnemonic: ` ${LOCAL_PHRASE.toUpperCase()} ` })
      .catch((reason: unknown) => reason)

    expect(createdAgain).toBeInstanceOf(RecoveryPhraseExistsError)
    expect(createdAgain).toHaveProperty(
      'walletId',
      accountModel.accountGroups[localGroupId]!.walletId,
    )

    await service.importAccount({ mnemonic: IMPORTED_PHRASE })
    const before = getKeyManagerState()

    expect(
      await service.importAccount({ mnemonic: IMPORTED_PHRASE }).catch((reason: unknown) => reason),
    ).toBeInstanceOf(RecoveryPhraseExistsError)
    expect(getKeyManagerState()).toBe(before)
  })

  test('tells how long each phrase is without revealing it', async () => {
    const { service } = setup()
    const { wallets } = await service.importAccount({
      mnemonic: [...Array.from({ length: 23 }, () => 'abandon'), 'art'].join(' '),
    })

    expect(wallets.map(({ phraseWordCount }) => phraseWordCount)).toEqual([12, 24])
  })

  test('names the next account of each wallet as creating it does', async () => {
    const { service } = setup()
    const [{ id: walletId, nextAccountName }] = service.getState().wallets as [WalletSummary]
    const created = await service.createAccount({ walletId })

    expect(nextAccountName).toBe('Account 2')
    expect(
      created.accountGroups.find(({ id }) => id === created.selectedAccountGroupId)?.name,
    ).toBe(nextAccountName)
    expect(created.wallets[0]?.nextAccountName).toBe('Account 3')
  })

  test('brings a removed account back as the next one', async () => {
    const { getKeyManagerState, localGroupId, service } = setup()
    const { walletId } = getKeyManagerState().accountModel.accountGroups[localGroupId]!

    await service.createAccount({ walletId })
    const removed = await service.removeAccount({ accountGroupId: localGroupId })

    expect(removed.wallets[0]?.nextAccountName).toBe('Account 1')

    const restored = await service.createAccount({ walletId })
    const group = restored.accountGroups.find(({ id }) => id === restored.selectedAccountGroupId)

    expect(group).toMatchObject({ groupIndex: 0, name: 'Account 1' })
    expect(restored.wallets[0]?.nextAccountName).toBe('Account 3')
  })

  test('reveals the phrase of a wallet', async () => {
    const { getKeyManagerState, localGroupId, service } = setup()
    const { selectedAccountGroupId: importedGroupId } = await service.importAccount({
      mnemonic: IMPORTED_PHRASE.toUpperCase(),
    })
    const { accountGroups } = getKeyManagerState().accountModel

    expect(
      service.revealRecoveryPhrase({ walletId: accountGroups[importedGroupId]!.walletId }),
    ).toEqual({ phrase: IMPORTED_PHRASE })
    expect(
      service.revealRecoveryPhrase({ walletId: accountGroups[localGroupId]!.walletId }),
    ).toEqual({ phrase: LOCAL_PHRASE })
    expect(() => service.revealRecoveryPhrase({ walletId: 'wallet:missing' })).toThrow(
      'Unknown wallet: wallet:missing',
    )
  })

  test('removes a wallet with its account groups and its secret', async () => {
    const { getKeyManagerState, localGroupId, purged, service } = setup()
    const { selectedAccountGroupId: importedGroupId } = await service.importAccount({
      mnemonic: IMPORTED_PHRASE,
    })
    const importedWallet =
      getKeyManagerState().accountModel.wallets[
        getKeyManagerState().accountModel.accountGroups[importedGroupId]!.walletId
      ]!

    const accounts = await service.removeWallet({ walletId: importedWallet.id })
    const { accountModel, secretMaterials } = getKeyManagerState()

    expect(secretMaterials[importedWallet.keySourceId]).toBeUndefined()
    expect(accountModel.keySources[importedWallet.keySourceId]).toBeUndefined()
    expect(accountModel.wallets[importedWallet.id]).toBeUndefined()
    expect(accounts.selectedAccountGroupId).toBe(localGroupId)
    expect(Object.values(secretMaterials).map(secret => secret.value)).toEqual([LOCAL_PHRASE])
    expect(purged).toEqual([importedGroupId])
  })

  test('creates the next account of the wallet asked for, even when another is selected', async () => {
    const { getKeyManagerState, localGroupId, service } = setup()
    const localWalletId = getKeyManagerState().accountModel.accountGroups[localGroupId]!.walletId
    const imported = await service.importAccount({ mnemonic: IMPORTED_PHRASE })

    const created = await service.createAccount({ walletId: localWalletId })
    const group = created.accountGroups.find(({ id }) => id === created.selectedAccountGroupId)!

    expect(created.selectedAccountGroupId).not.toBe(imported.selectedAccountGroupId)
    expect(group).toMatchObject({ groupIndex: 1, name: 'Account 2', walletId: localWalletId })
  })

  test('keeps a wallet imported once its first account is gone', async () => {
    const { getKeyManagerState, service } = setup()
    const { selectedAccountGroupId: firstGroupId } = await service.importAccount({
      mnemonic: IMPORTED_PHRASE,
    })
    const walletId = getKeyManagerState().accountModel.accountGroups[firstGroupId]!.walletId

    await service.createAccount({ walletId })
    const { wallets } = await service.removeAccount({ accountGroupId: firstGroupId })

    expect(wallets.find(({ id }) => id === walletId)?.imported).toBe(true)
  })

  test('emits accountsChanged when an account is selected, created or removed', async () => {
    const { emitted, getKeyManagerState, localGroupId, service } = setup()
    const accountsChanged = ['accountsChanged'] satisfies WalletEventName[]

    const created = await service.createAccount({
      walletId: getKeyManagerState().accountModel.accountGroups[localGroupId]!.walletId,
    })

    expect(created.selectedAccountGroupId).not.toBe(localGroupId)
    expect(emitted.splice(0)).toEqual(accountsChanged)

    await service.setSelected({ accountGroupId: localGroupId })

    expect(emitted.splice(0)).toEqual(accountsChanged)

    await service.removeAccount({ accountGroupId: created.selectedAccountGroupId })

    expect(emitted.splice(0)).toEqual(accountsChanged)

    await service.rename({ accountGroupId: localGroupId, name: ' Main ' })

    expect(emitted).toEqual([])
    expect(service.getState().accountGroups.map(group => group.name)).toEqual(['Main'])
  })
})
