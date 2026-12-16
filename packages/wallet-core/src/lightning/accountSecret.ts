import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import { getWalletMnemonic } from '../key-manager/state/seed-material'
import type { KeyManagerStore } from '../key-manager/storage/keyManagerStore'
import type { WalletNative } from '../ports'
import type { AccountSecretAccess, NodeDerivation } from './contract'
import { LightningError } from './errors'

/** The native calls BIP-85 derivation takes. */
export type Bip85Native = Pick<WalletNative, 'Mnemonic' | 'Network' | 'Signer'>

/**
 * An account group's secret on demand, from the key manager: its wallet's phrase and its index in
 * that wallet. Unlocked only; rejects an unknown account group with `invalid-request`.
 */
export function createLightningAccountSecret({
  keyManager,
}: {
  keyManager: Pick<KeyManagerStore, 'getUnlockedState'>
}): (accountGroupId: AccountGroupId) => AccountSecretAccess {
  return accountGroupId => async run => {
    const state = keyManager.getUnlockedState()
    const group = state.accountModel.accountGroups[accountGroupId]

    if (!group) {
      throw new LightningError('invalid-request', `Unknown account group: ${accountGroupId}`)
    }

    const keySourceId = state.accountModel.wallets[group.walletId]?.keySourceId

    return run({
      accountIndex: group.groupIndex ?? 0,
      walletMnemonic: getWalletMnemonic(state, keySourceId),
    })
  }
}

/**
 * The node mnemonic `derivation` gives from `walletMnemonic`. The native signer derives BIP-85 in
 * English on a Bitcoin master whatever its network is, so the phrase is the same on every chain.
 */
export function deriveNodeMnemonic(
  native: Bip85Native,
  walletMnemonic: string,
  { index, words }: NodeDerivation,
): string {
  return new native.Signer(new native.Mnemonic(walletMnemonic), native.Network.mainnet())
    .deriveBip85Mnemonic(index, words)
    .toString()
}
