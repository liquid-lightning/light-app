import type { BitcoinKeychain } from '@repo/wallet-native'
import {
  BITCOIN_ADDRESS_INTENTIONS,
  BITCOIN_WALLET_RPC_METHODS,
  type BitcoinAccountAddress,
  type BitcoinGetAccountAddressesResult,
} from '@repo/wallet-rpc'

import { type ConfirmationAccount, confirmationAccountOf } from '../../../../accounts/accountGroups'
import { hasKind } from '../../../../shared/guards'
import { createWalletMethod } from '../../../../wallet-methods/createWalletMethod'
import type { BitcoinAccount } from '../../adapters/bdk/BitcoinAccount'
import type { BitcoinNative } from '../../adapters/bdk/BitcoinNative'
import type { BitcoinAccounts } from '../../adapters/bdk/createBitcoinAccounts'
import { bitcoinChainLabel } from '../../chains/BitcoinChainRecord'
import { type BitcoinRpcMethodContext, resolveBitcoinDappAccount } from '../BitcoinRpcContext'
import {
  type ParsedBitcoinGetAccountAddressesParams,
  parseBitcoinGetAccountAddressesParams,
} from '../validation'

export const BITCOIN_GET_ACCOUNT_ADDRESSES_CONFIRMATION_KIND = 'bitcoin.getAccountAddresses'

export type BitcoinGetAccountAddressesConfirmationData = ConfirmationAccount & {
  /** The account's first external address. */
  address: string
  kind: typeof BITCOIN_GET_ACCOUNT_ADDRESSES_CONFIRMATION_KIND
  network: string
}

export function isBitcoinGetAccountAddressesConfirmationData(
  data: unknown,
): data is BitcoinGetAccountAddressesConfirmationData {
  return hasKind(data, BITCOIN_GET_ACCOUNT_ADDRESSES_CONFIRMATION_KIND)
}

/**
 * The addresses a dapp needs to see the account's coins (Reown, "dynamic wallet"): the first
 * external one, every one holding a coin, and the next unused receive and change address. Only
 * revealed addresses are shared: a scan after the wallet's first one checks only those, so coins
 * a dapp sent to one past them would stay unseen.
 */
async function readAccountAddresses(
  accounts: Pick<BitcoinAccounts, 'ensureScanned' | 'save' | 'serially'>,
  native: Pick<BitcoinNative, 'BitcoinKeychain'>,
  account: BitcoinAccount,
): Promise<BitcoinGetAccountAddressesResult> {
  const { External, Internal } = native.BitcoinKeychain
  const entry = (
    address: string,
    keychain: BitcoinKeychain,
    index: number,
  ): BitcoinAccountAddress => ({
    address,
    intention: BITCOIN_ADDRESS_INTENTIONS.PAYMENT,
    path: `${account.path}/${keychain === External ? 0 : 1}/${index}`,
  })

  return accounts.serially(account, async () => {
    await accounts.ensureScanned(account)

    const { wallet } = account
    const entries = [
      entry(account.address, External, 0),
      ...wallet
        .listUnspent()
        .map(({ address, index, keychain }) => entry(address, keychain, index)),
    ]

    for (const keychain of [External, Internal]) {
      const unused = wallet.nextUnusedAddress(keychain)

      entries.push(entry(unused.address, keychain, unused.index))
    }

    await accounts.save(account)

    // Once each: the first external address or an unused one may hold a coin too.
    return [...new Map(entries.map(found => [found.address, found])).values()]
  })
}

export const getBitcoinAccountAddresses = createWalletMethod<
  ParsedBitcoinGetAccountAddressesParams,
  BitcoinRpcMethodContext,
  { account: BitcoinAccount },
  BitcoinGetAccountAddressesResult
>({
  confirmation: ({ context, review }) => ({
    data: {
      ...confirmationAccountOf(
        context.keyManagerState.accountModel,
        review.account.accountGroupId,
        review.account.accountIndex,
      ),
      address: review.account.address,
      kind: BITCOIN_GET_ACCOUNT_ADDRESSES_CONFIRMATION_KIND,
      network: bitcoinChainLabel(context.chain),
    } satisfies BitcoinGetAccountAddressesConfirmationData,
    title: 'Share Bitcoin addresses?',
  }),
  execute: ({ context, params, review }) =>
    // Every address of a BIP-84 account is a payment address.
    params.intentions !== undefined &&
    !params.intentions.includes(BITCOIN_ADDRESS_INTENTIONS.PAYMENT)
      ? []
      : readAccountAddresses(context.accounts, context.native, review.account),
  id: BITCOIN_WALLET_RPC_METHODS.GET_ACCOUNT_ADDRESSES,
  parse: parseBitcoinGetAccountAddressesParams,
  read: true,
  review: async ({ context, params }) => ({
    account: await resolveBitcoinDappAccount(context, params.account),
  }),
})
