import { describe, expect, test } from 'bun:test'

import { hmac } from '@noble/hashes/hmac.js'
import { sha512 } from '@noble/hashes/sha2.js'
import { utf8ToBytes } from '@noble/hashes/utils.js'
import { HDKey } from '@scure/bip32'
import { entropyToMnemonic, mnemonicToSeedSync } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'

import { createAccountRegistry } from '../../../accounts/account-registry'
import type { AccountGroupId } from '../../../accounts/account-registry/model/identifiers'
import { addImportedSeedToKeyManagerState } from '../../../key-manager/state/import-seed'
import { createLocalRootKeyManagerState } from '../../../key-manager/state/local-root'
import { loadLiquidNativeHost } from '../../../testing/liquidNativeHost'
import type { SecureChainStore } from '../../chain-store/secureChainStore'
import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import type { LiquidChainGroup } from '../contract'
import { createLiquidAccounts } from '../services/accounts'
import {
  createLiquidLightningAccountSecret,
  deriveLightningNodeMnemonic,
  SERVICE_NODE_DERIVATION,
} from './liquidLightningKeys'

const lwk = await loadLiquidNativeHost()
const [mainnet, testnet] = createBuiltInLiquidChains()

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
  const accounts = createLiquidAccounts({
    // `inputOf` reads only the key manager.
    chainGroup: {} as LiquidChainGroup,
    chainStore: {} as SecureChainStore,
    keyManager: {
      getUnlockedState: () => state,
      updateUnlockedState: async () => state,
    },
  })
  const accountSecret = createLiquidLightningAccountSecret({ accounts, lwk })
  const nodeMnemonicOf = (accountGroupId: AccountGroupId) =>
    accountSecret(
      accountGroupId,
      testnet!,
    )(async mnemonic =>
      deriveLightningNodeMnemonic(lwk, testnet!, mnemonic, SERVICE_NODE_DERIVATION),
    )

  test('is the 24-word BIP-85 child at index 0 of each account’s own mnemonic', async () => {
    const [account0, account1, account2, imported] = await Promise.all(
      accountIds.map(nodeMnemonicOf),
    )

    expect(account0).toBe(bip85(ROOT, 24, 0))
    expect(account1).toBe(bip85(bip85(ROOT, 12, 1), 24, 0))
    expect(account2).toBe(bip85(bip85(ROOT, 12, 2), 24, 0))
    expect(imported).toBe(bip85(IMPORTED, 24, 0))
    expect(account0!.split(' ')).toHaveLength(24)
  })

  test('never equals an account seed, and differs per account', async () => {
    const nodeMnemonics = await Promise.all(accountIds.map(nodeMnemonicOf))
    const accountSeeds = await Promise.all(
      accountIds.map(id => accountSecret(id, testnet!)(async mnemonic => mnemonic)),
    )

    expect(accountSeeds.every(seed => seed.split(' ').length === 12)).toBe(true)
    expect(new Set([...nodeMnemonics, ...accountSeeds]).size).toBe(
      nodeMnemonics.length + accountSeeds.length,
    )
    // Created accounts are the root's 12-word children; the node is its 24-word child.
    expect(accountSeeds.slice(1, 3)).toEqual([bip85(ROOT, 12, 1), bip85(ROOT, 12, 2)])
  })

  test('is the same on every network', () => {
    expect(deriveLightningNodeMnemonic(lwk, mainnet!, ROOT, SERVICE_NODE_DERIVATION)).toBe(
      deriveLightningNodeMnemonic(lwk, testnet!, ROOT, SERVICE_NODE_DERIVATION),
    )
  })
})
