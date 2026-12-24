import { bytesToHex } from '@noble/hashes/utils.js'
import type { BitcoinKeychain } from '@repo/wallet-native'
import {
  BITCOIN_SIGN_MESSAGE_PROTOCOLS,
  BITCOIN_WALLET_RPC_METHODS,
  type BitcoinSignMessageProtocol,
  type BitcoinSignMessageResult,
} from '@repo/wallet-rpc'

import { type ConfirmationAccount, confirmationAccountOf } from '../../../../accounts/accountGroups'
import { base64ToBytes } from '../../../../shared/base64'
import { hasKind } from '../../../../shared/guards'
import { createWalletMethod } from '../../../../wallet-methods/createWalletMethod'
import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcInvalidParamsError,
} from '../../../../wallet-rpc/errors'
import type { BitcoinAccount } from '../../adapters/bdk/BitcoinAccount'
import type { BitcoinNative } from '../../adapters/bdk/BitcoinNative'
import { bitcoinChainLabel } from '../../chains/BitcoinChainRecord'
import { type BitcoinRpcMethodContext, resolveBitcoinDappAccount } from '../BitcoinRpcContext'
import { type ParsedBitcoinSignMessageParams, parseBitcoinSignMessageParams } from '../validation'

export const BITCOIN_SIGN_MESSAGE_CONFIRMATION_KIND = 'bitcoin.signMessage'

export type BitcoinSignMessageConfirmationData = ConfirmationAccount & {
  /** The address whose key signs. */
  address: string
  kind: typeof BITCOIN_SIGN_MESSAGE_CONFIRMATION_KIND
  message: string
  network: string
  protocol: BitcoinSignMessageProtocol
}

export function isBitcoinSignMessageConfirmationData(
  data: unknown,
): data is BitcoinSignMessageConfirmationData {
  return hasKind(data, BITCOIN_SIGN_MESSAGE_CONFIRMATION_KIND)
}

type SigningKey = { address: string; index: number; keychain: BitcoinKeychain }

/**
 * Where `address` sits in the account: the first external address, a coin's, or a revealed one;
 * rejects an address that is not the account's.
 */
function signingKeyOf(
  native: Pick<BitcoinNative, 'BitcoinKeychain'>,
  account: BitcoinAccount,
  address: string,
): SigningKey {
  const { External, Internal } = native.BitcoinKeychain

  if (address === account.address) return { address, index: 0, keychain: External }

  const coin = account.wallet.listUnspent().find(utxo => utxo.address === address)

  if (coin) return { address, index: coin.index, keychain: coin.keychain }

  for (const keychain of [External, Internal]) {
    const last = account.wallet.lastRevealedIndex(keychain) ?? -1

    for (let index = 0; index <= last; index += 1) {
      if (account.wallet.peekAddress(keychain, index).address === address) {
        return { address, index, keychain }
      }
    }
  }

  throw new WalletRpcInvalidParamsError(
    'The address is not one of this account’s.',
    { address },
    WALLET_RPC_ERROR_REASONS.INVALID_MESSAGE_SIGNING_REQUEST,
  )
}

export const signBitcoinMessage = createWalletMethod<
  ParsedBitcoinSignMessageParams,
  BitcoinRpcMethodContext,
  { account: BitcoinAccount; key: SigningKey },
  BitcoinSignMessageResult
>({
  confirmation: ({ context, params, review }) => ({
    confirmLabel: 'Sign',
    data: {
      ...confirmationAccountOf(
        context.keyManagerState.accountModel,
        review.account.accountGroupId,
        review.account.accountIndex,
      ),
      address: review.key.address,
      kind: BITCOIN_SIGN_MESSAGE_CONFIRMATION_KIND,
      message: params.message,
      network: bitcoinChainLabel(context.chain),
      protocol: params.protocol,
    } satisfies BitcoinSignMessageConfirmationData,
    title: 'Sign a message?',
  }),
  execute: async ({ context, params, review }) => {
    const { BitcoinMessageProtocol } = context.native
    const { address, index, keychain } = review.key
    const signature = await context.accounts.withSigner(review.account, signer =>
      signer.signMessage(
        params.message,
        keychain,
        index,
        params.protocol === BITCOIN_SIGN_MESSAGE_PROTOCOLS.BIP322
          ? BitcoinMessageProtocol.Bip322Simple
          : BitcoinMessageProtocol.Ecdsa,
      ),
    )

    return { address, signature: bytesToHex(base64ToBytes(signature)) }
  },
  id: BITCOIN_WALLET_RPC_METHODS.SIGN_MESSAGE,
  parse: parseBitcoinSignMessageParams,
  review: async ({ context, params }) => {
    const account = await resolveBitcoinDappAccount(context, params.account)
    // The account's addresses are bech32, case-insensitive and lowercase in canonical form.
    const address = params.address?.trim().toLowerCase() ?? account.address

    return { account, key: signingKeyOf(context.native, account, address) }
  },
})
