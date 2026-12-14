import type { AccountGroupId } from '../../../accounts/account-registry/model/identifiers'
import type { AccountSecretAccess, NodeDerivation } from '../../../lightning/contract'
import { LightningError } from '../../../lightning/errors'
import type { LiquidNative } from '../../../ports'
import { createLwkNetwork } from '../adapters/lwk/createLwkNetwork'
import { withAccountMnemonic } from '../adapters/lwk/wallet/withAccountMnemonic'
import type { ResolveLiquidWalletAccountInput } from '../application/backends/LiquidWalletBackend'
import type { LiquidChainRecord } from '../chains/LiquidChainRecord'
import type { LiquidAccounts } from '../services/accounts'

/**
 * The service-held node's secret: `bip85(account, 0, 24)`, path `m/83696968'/39'/0'/24'/0'`.
 * Account seeds are 12-word children (`…/12'/N'`), so a node secret never equals one.
 */
export const SERVICE_NODE_DERIVATION: NodeDerivation = { index: 0, scheme: 'bip85', words: 24 }

/**
 * The node mnemonic of `accountMnemonic`. LWK derives BIP-85 in English on a Bitcoin master
 * whatever `chain` is, so every network yields the same phrase.
 */
export function deriveLightningNodeMnemonic(
  lwk: LiquidNative,
  chain: LiquidChainRecord,
  accountMnemonic: string,
  { index, words }: NodeDerivation,
): string {
  return new lwk.Signer(new lwk.Mnemonic(accountMnemonic), createLwkNetwork(lwk, chain))
    .deriveBip85Mnemonic(index, words)
    .toString()
}

/** The account group's wallet input on `chain`; rejects an unknown account group. */
export function lightningAccountInput(
  accounts: Pick<LiquidAccounts, 'inputOf'>,
  accountGroupId: AccountGroupId,
  chain: LiquidChainRecord,
): ResolveLiquidWalletAccountInput {
  const input = accounts.inputOf(accountGroupId, chain)

  if (!input)
    throw new LightningError('invalid-request', `Unknown account group: ${accountGroupId}`)

  return input
}

/** An account group's mnemonic on demand: its wallet's phrase, or its BIP-85 child for N > 0. */
export function createLiquidLightningAccountSecret({
  accounts,
  lwk,
}: {
  accounts: Pick<LiquidAccounts, 'inputOf'>
  lwk: LiquidNative
}): (accountGroupId: AccountGroupId, chain: LiquidChainRecord) => AccountSecretAccess {
  return (accountGroupId, chain) => async run =>
    withAccountMnemonic(lwk, lightningAccountInput(accounts, accountGroupId, chain), run)
}
