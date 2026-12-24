import type { BitcoinPsbtDetails, BitcoinPsbtLike, BitcoinSighashType } from '@repo/wallet-native'
import { BITCOIN_WALLET_RPC_METHODS, type BitcoinSignPsbtResult } from '@repo/wallet-rpc'

import { type ConfirmationAccount, confirmationAccountOf } from '../../../../accounts/accountGroups'
import { hasKind } from '../../../../shared/guards'
import { createWalletMethod } from '../../../../wallet-methods/createWalletMethod'
import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcError,
  WalletRpcInvalidParamsError,
  WalletRpcResourceUnavailableError,
} from '../../../../wallet-rpc/errors'
import { SIGN_TRANSACTION_ACTION } from '../../../../wallet/activityActions'
import type { BitcoinAccount } from '../../adapters/bdk/BitcoinAccount'
import type { BitcoinNative } from '../../adapters/bdk/BitcoinNative'
import { bitcoinChainLabel } from '../../chains/BitcoinChainRecord'
import { bitcoinAssetId } from '../../domain/BitcoinAsset'
import {
  type BitcoinRpcMethodContext,
  bitcoinTransactionReceipt,
  isAccountAddress,
  resolveBitcoinDappAccount,
} from '../BitcoinRpcContext'
import {
  type ParsedBitcoinSignPsbtInput,
  type ParsedBitcoinSignPsbtParams,
  parseBitcoinSignPsbtParams,
  SIGHASH_ALL,
} from '../validation'

export const BITCOIN_SIGN_PSBT_CONFIRMATION_KIND = 'bitcoin.signPsbt'

/** A PSBT as the person reviews it: amounts in sats, what is the account's marked. */
export type BitcoinPsbtReview = {
  /** Unknown when an input's amount is. */
  fee?: string
  inputs: { amount?: string; index: number; isMine: boolean; txid: string; vout: number }[]
  /** What the transaction adds to the account (negative: takes from it), fee included. */
  netAmount: string
  outputs: {
    /** None for a script without an address (OP_RETURN). */
    address?: string
    amount: string
    index: number
    /** Change back to the account. */
    isChange: boolean
    isMine: boolean
  }[]
}

export type BitcoinSignPsbtConfirmationData = ConfirmationAccount & {
  /** The one sighash type besides ALL the signatures may use, when the dapp declared one. */
  allowedSighash?: number
  broadcast: boolean
  kind: typeof BITCOIN_SIGN_PSBT_CONFIRMATION_KIND
  network: string
  /** The inputs the wallet signs. */
  signInputs: number[]
  transaction: BitcoinPsbtReview
}

export function isBitcoinSignPsbtConfirmationData(
  data: unknown,
): data is BitcoinSignPsbtConfirmationData {
  return hasKind(data, BITCOIN_SIGN_PSBT_CONFIRMATION_KIND)
}

type SignPsbtReview = {
  account: BitcoinAccount
  allowedSighash?: number
  psbt: BitcoinPsbtLike
  transaction: BitcoinPsbtReview
}

function toReview(
  native: Pick<BitcoinNative, 'BitcoinKeychain'>,
  { fee, inputs, outputs }: BitcoinPsbtDetails,
): BitcoinPsbtReview {
  const spent = inputs.reduce((sum, input) => sum + (input.isMine ? (input.amount ?? 0n) : 0n), 0n)
  const kept = outputs.reduce((sum, output) => sum + (output.isMine ? output.amount : 0n), 0n)

  return {
    ...(fee === undefined ? {} : { fee: fee.toString() }),
    inputs: inputs.map(({ amount, isMine, txid, vout }, index) => ({
      ...(amount === undefined ? {} : { amount: amount.toString() }),
      index,
      isMine,
      txid,
      vout,
    })),
    netAmount: (kept - spent).toString(),
    outputs: outputs.map(({ address, amount, isMine, keychain }, index) => ({
      ...(address === undefined ? {} : { address }),
      amount: amount.toString(),
      index,
      isChange: keychain === native.BitcoinKeychain.Internal,
      isMine,
    })),
  }
}

/**
 * The one sighash type besides ALL the request allows; refuses instead of asking for approval
 * what the wallet would not sign: an input the PSBT lacks or that is not the account's, an address
 * that is not the account's, several sighash types besides ALL.
 */
function checkSignable(
  account: BitcoinAccount,
  signInputs: ParsedBitcoinSignPsbtInput[],
  details: BitcoinPsbtDetails,
): number | undefined {
  const refuse = (message: string, data: object): never => {
    throw new WalletRpcInvalidParamsError(
      message,
      data,
      WALLET_RPC_ERROR_REASONS.INVALID_PSBT_REQUEST,
    )
  }
  const declared = new Set<number>()

  for (const { address, index, sighashTypes } of signInputs) {
    const input = details.inputs[index]

    if (input === undefined) refuse(`The transaction has no input at index ${index}.`, { index })
    else if (!input.isMine) {
      refuse(`The input at index ${index} is not this account's, so the wallet refuses to sign.`, {
        index,
      })
    }

    if (!isAccountAddress(account, address)) {
      refuse(`The address ${address} is not this account's.`, { address, index })
    }

    for (const type of sighashTypes) if (type !== SIGHASH_ALL) declared.add(type)
  }

  if (declared.size > 1) {
    refuse('The wallet signs with at most one sighash type besides ALL per request.', {
      sighashTypes: [...declared],
    })
  }

  return [...declared][0]
}

function nativeSighash(
  native: Pick<BitcoinNative, 'BitcoinSighashType'>,
  type: number,
): BitcoinSighashType {
  const { BitcoinSighashType: Sighash } = native
  const types: Record<number, BitcoinSighashType> = {
    0x01: Sighash.All,
    0x02: Sighash.None,
    0x03: Sighash.Single,
    0x81: Sighash.AllAnyoneCanPay,
    0x82: Sighash.NoneAnyoneCanPay,
    0x83: Sighash.SingleAnyoneCanPay,
  }

  return types[type]!
}

/** Signs a dapp's PSBT with the account's keys, only the inputs it listed, and sends it if asked. */
export const signBitcoinPsbt = createWalletMethod<
  ParsedBitcoinSignPsbtParams,
  BitcoinRpcMethodContext,
  SignPsbtReview,
  BitcoinSignPsbtResult
>({
  confirmation: ({ context, params, review }) => ({
    confirmLabel: params.broadcast ? 'Sign and send' : 'Sign',
    data: {
      ...confirmationAccountOf(
        context.keyManagerState.accountModel,
        review.account.accountGroupId,
        review.account.accountIndex,
      ),
      ...(review.allowedSighash === undefined ? {} : { allowedSighash: review.allowedSighash }),
      broadcast: params.broadcast,
      kind: BITCOIN_SIGN_PSBT_CONFIRMATION_KIND,
      network: bitcoinChainLabel(context.chain),
      signInputs: params.signInputs.map(({ index }) => index),
      transaction: review.transaction,
    } satisfies BitcoinSignPsbtConfirmationData,
    title: 'Sign a transaction?',
  }),
  execute: async ({ context, params, review }) => {
    const { accounts, native, sentTransactions, transfers } = context
    const { account, allowedSighash, psbt, transaction } = review
    let signed: BitcoinPsbtLike

    try {
      signed = await accounts.withSigner(account, signer =>
        signer.signPsbt(
          psbt,
          params.signInputs.map(({ index }) => index),
          allowedSighash === undefined ? undefined : nativeSighash(native, allowedSighash),
        ),
      )
    } catch (error) {
      if (error instanceof WalletRpcError) throw error

      const failure = native.BitcoinError.Signing.instanceOf(error)
        ? new WalletRpcInvalidParamsError(
            'The wallet cannot sign the inputs as the transaction asks.',
            undefined,
            WALLET_RPC_ERROR_REASONS.INVALID_PSBT_REQUEST,
          )
        : new WalletRpcResourceUnavailableError(
            'Could not sign the transaction.',
            undefined,
            WALLET_RPC_ERROR_REASONS.WALLET_PSBT_SIGNING_FAILED,
          )

      failure.cause = error

      throw failure
    }

    const result = { psbt: signed.toBase64() }

    // Only a transaction every input signed exists yet: one still missing signatures holds nothing.
    if (!signed.isFinalized()) {
      if (!params.broadcast) return result

      throw new WalletRpcInvalidParamsError(
        'The transaction needs signatures for other inputs before it can be sent.',
        undefined,
        WALLET_RPC_ERROR_REASONS.INVALID_PSBT_REQUEST,
      )
    }

    const transfer = { hex: signed.extractTxHex(), txid: signed.txid() }
    const note = {
      action: SIGN_TRANSACTION_ACTION,
      origin: context.requester?.verified.origin ?? '',
    }

    if (params.broadcast) {
      const txid = await accounts.serially(account, () =>
        transfers.broadcast(account, transfer, note),
      )

      return { ...result, txid }
    }

    const spent = transaction.inputs.reduce(
      (sum, input) => sum + (input.isMine ? BigInt(input.amount ?? 0) : 0n),
      0n,
    )

    await sentTransactions.remember(account, transfer, {
      ...note,
      holding: [{ amount: spent.toString(), assetId: bitcoinAssetId(account.chain.id) }],
    })

    return result
  },
  id: BITCOIN_WALLET_RPC_METHODS.SIGN_PSBT,
  parse: parseBitcoinSignPsbtParams,
  receipt: ({ context, result, review }) =>
    bitcoinTransactionReceipt(context.chain, {
      amount: BigInt(review.transaction.netAmount),
      fee: review.transaction.fee === undefined ? undefined : BigInt(review.transaction.fee),
      ...(result.txid === undefined ? {} : { txid: result.txid }),
    }),
  review: async ({ context, params }) => {
    const account = await resolveBitcoinDappAccount(context, params.account)
    let psbt: BitcoinPsbtLike

    try {
      psbt = context.native.BitcoinPsbt.fromBase64(params.psbt)
    } catch (error) {
      const failure = new WalletRpcInvalidParamsError(
        'The PSBT does not parse.',
        undefined,
        WALLET_RPC_ERROR_REASONS.INVALID_PSBT_REQUEST,
      )

      failure.cause = error

      throw failure
    }

    const details = await context.accounts.serially(account, async () => {
      await context.accounts.ensureScanned(account)

      return account.wallet.psbtDetails(psbt)
    })
    const allowedSighash = checkSignable(account, params.signInputs, details)

    return {
      account,
      ...(allowedSighash === undefined ? {} : { allowedSighash }),
      psbt,
      transaction: toReview(context.native, details),
    }
  },
})
