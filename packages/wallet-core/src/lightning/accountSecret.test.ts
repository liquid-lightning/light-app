import { describe, expect, test } from 'bun:test'

import { hmac } from '@noble/hashes/hmac.js'
import { sha512 } from '@noble/hashes/sha2.js'
import { utf8ToBytes } from '@noble/hashes/utils.js'
import { HDKey } from '@scure/bip32'
import { entropyToMnemonic, mnemonicToSeedSync } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'

import { createAccountRegistry } from '../accounts/account-registry'
import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import { addImportedSeedToKeyManagerState } from '../key-manager/state/import-seed'
import { createLocalRootKeyManagerState } from '../key-manager/state/local-root'
import { loadWalletNativeHost } from '../testing/walletNativeHost'
import { createLightningAccountSecret, deriveNodeMnemonic } from './accountSecret'
import { serviceNodeDerivation } from './contract'
import { isLightningError } from './errors'

const native = await loadWalletNativeHost()

const ROOT =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const IMPORTED = 'legal winner thank year wave sausage worth useful legal winner thank yellow'

/** BIP-85 BIP39 application, computed independently of LWK: `m/83696968'/39'/0'/{words}'/{index}'`. */
function bip85(mnemonic: string, words: 12 | 24, index: number): string {
  const child = HDKey.fromMasterSeed(mnemonicToSeedSync(mnemonic)).derive(
    `m/83696968'/39'/0'/${words}'/${index}'`,
  )
  const entropy = hmac(sha512, utf8ToBytes('bip-entropy-from-k'), child.privateKey!)

  return entropyToMnemonic(entropy.slice(0, words === 24 ? 32 : 16), wordlist)
}

/** The root wallet with accounts 0..2 and an imported wallet. */
function keyManagerState() {
  const dependencies = { clock: { now: () => 1 }, crypto: globalThis.crypto }
  const registry = createAccountRegistry(dependencies)
  let state = createLocalRootKeyManagerState({ seedMaterial: ROOT }, dependencies)
  const [root] = Object.values(state.accountModel.wallets)
  const accountIds: AccountGroupId[] = [state.accountModel.selectedAccountGroupId!]

  for (let index = 1; index <= 2; index += 1) {
    const { accountGroup, accountModel } = registry.createNextAccountGroup({
      accountModel: state.accountModel,
      walletId: root!.id,
    })

    state = { ...state, accountModel }
    accountIds.push(accountGroup.id)
  }

  state = addImportedSeedToKeyManagerState(state, { seedMaterial: IMPORTED }, dependencies)
  accountIds.push(state.accountModel.selectedAccountGroupId!)

  return { accountIds, state }
}

describe('the service node secret', () => {
  const { accountIds, state } = keyManagerState()
  const accountSecret = createLightningAccountSecret({
    keyManager: { getUnlockedState: () => state },
  })
  const nodeMnemonicOf = (accountGroupId: AccountGroupId) =>
    accountSecret(accountGroupId)(async ({ accountIndex, walletMnemonic }) =>
      deriveNodeMnemonic(native, walletMnemonic, serviceNodeDerivation(accountIndex)),
    )

  test('is the 24-word BIP-85 child of the wallet’s phrase at the account’s index', async () => {
    const [account0, account1, account2, imported] = await Promise.all(
      accountIds.map(nodeMnemonicOf),
    )

    // Account 0 keeps the node it had before standard numbering: `bip85(phrase, 24, 0)`.
    expect(account0).toBe(bip85(ROOT, 24, 0))
    expect(account1).toBe(bip85(ROOT, 24, 1))
    expect(account2).toBe(bip85(ROOT, 24, 2))
    expect(imported).toBe(bip85(IMPORTED, 24, 0))
    expect(account0!.split(' ')).toHaveLength(24)
  })

  test("hands over the wallet's own phrase and the account's index in it", async () => {
    const secrets = await Promise.all(
      accountIds.map(id => accountSecret(id)(async secret => secret)),
    )

    expect(secrets).toEqual([
      { accountIndex: 0, walletMnemonic: ROOT },
      { accountIndex: 1, walletMnemonic: ROOT },
      { accountIndex: 2, walletMnemonic: ROOT },
      { accountIndex: 0, walletMnemonic: IMPORTED },
    ])
  })

  test("differs per account, and never equals a wallet's phrase", async () => {
    const nodeMnemonics = await Promise.all(accountIds.map(nodeMnemonicOf))

    expect(new Set([...nodeMnemonics, ROOT, IMPORTED]).size).toBe(nodeMnemonics.length + 2)
  })

  test('rejects an unknown account group', async () => {
    const error = await accountSecret('account-group:unknown')(async secret => secret).catch(
      (rejection: unknown) => rejection,
    )

    expect(isLightningError(error, 'invalid-request')).toBe(true)
  })
})
