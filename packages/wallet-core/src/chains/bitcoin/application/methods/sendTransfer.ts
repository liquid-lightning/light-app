import { BITCOIN_WALLET_RPC_METHODS, type BitcoinSendTransferResult } from '@repo/wallet-rpc'

import { type ConfirmationAccount, confirmationAccountOf } from '../../../../accounts/accountGroups'
import { hasKind } from '../../../../shared/guards'
import { createWalletMethod } from '../../../../wallet-methods/createWalletMethod'
import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcInvalidParamsError,
} from '../../../../wallet-rpc/errors'
import { SEND_TRANSFER_ACTION } from '../../../../wallet/activityActions'
import { chosenSpeed } from '../../../../wallet/feeSpeeds'
import type { TransferQuote } from '../../../../wallet/types'
import type { BitcoinAccount } from '../../adapters/bdk/BitcoinAccount'
import type { BitcoinTransfer } from '../../adapters/bdk/createBitcoinTransfers'
import { type BITCOIN_FAMILY, bitcoinChainLabel } from '../../chains/BitcoinChainRecord'
import {
  type BitcoinRpcMethodContext,
  bitcoinTransactionReceipt,
  isAccountAddress,
  resolveBitcoinDappAccount,
} from '../BitcoinRpcContext'
import { type ParsedBitcoinSendTransferParams, parseBitcoinSendTransferParams } from '../validation'

export const BITCOIN_SEND_TRANSFER_CONFIRMATION_KIND = 'bitcoin.sendTransfer'

/**
 * A dapp's transfer as its confirmation shows it, quoted at each fee speed. The person's choice
 * is a `FeeSpeedChoice`; without one it goes at `DEFAULT_FEE_SPEED`.
 */
export type BitcoinSendTransferConfirmationData = ConfirmationAccount & {
  /** Sats. */
  amount: string
  kind: typeof BITCOIN_SEND_TRANSFER_CONFIRMATION_KIND
  network: string
  quotes: TransferQuote<typeof BITCOIN_FAMILY>[]
  recipientAddress: string
}

export function isBitcoinSendTransferConfirmationData(
  data: unknown,
): data is BitcoinSendTransferConfirmationData {
  return hasKind(data, BITCOIN_SEND_TRANSFER_CONFIRMATION_KIND)
}

type SendTransferReview = {
  account: BitcoinAccount
  quotes: TransferQuote<typeof BITCOIN_FAMILY>[]
  transfer: BitcoinTransfer
}

function chosenQuote(
  { quotes }: SendTransferReview,
  choice: unknown,
): TransferQuote<typeof BITCOIN_FAMILY> {
  const speed = chosenSpeed(choice)

  return quotes.find(quote => quote.speed === speed)!
}

/** Sends the dapp's payment from the account at the speed the person picks. */
export const sendBitcoinTransfer = createWalletMethod<
  ParsedBitcoinSendTransferParams,
  BitcoinRpcMethodContext,
  SendTransferReview,
  BitcoinSendTransferResult
>({
  confirmation: ({ context, params, review }) => ({
    confirmLabel: 'Send',
    data: {
      ...confirmationAccountOf(
        context.keyManagerState.accountModel,
        review.account.accountGroupId,
        review.account.accountIndex,
      ),
      amount: params.amount.toString(),
      kind: BITCOIN_SEND_TRANSFER_CONFIRMATION_KIND,
      network: bitcoinChainLabel(context.chain),
      quotes: review.quotes,
      recipientAddress: review.transfer.address,
    } satisfies BitcoinSendTransferConfirmationData,
    title: 'Send a transfer?',
  }),
  execute: async ({ choice, context, review }) => {
    const { details, fee } = chosenQuote(review, choice)

    return {
      txid: await context.transfers.send(review.account, {
        feeRateSatPerKvb: details.feeRateSatPerKvb,
        maxFee: BigInt(fee),
        note: {
          action: SEND_TRANSFER_ACTION,
          origin: context.requester?.verified.origin ?? '',
        },
        transfer: review.transfer,
      }),
    }
  },
  id: BITCOIN_WALLET_RPC_METHODS.SEND_TRANSFER,
  parse: parseBitcoinSendTransferParams,
  receipt: ({ choice, context, params, result, review }) => {
    const fee = BigInt(chosenQuote(review, choice).fee)

    return bitcoinTransactionReceipt(context.chain, {
      amount: -(params.amount + fee),
      fee,
      txid: result.txid,
    })
  },
  review: async ({ context, params }) => {
    const { chain, transfers } = context
    const account = await resolveBitcoinDappAccount(context, params.account)
    const transfer = {
      address: transfers.recipientOf(chain, params.recipientAddress),
      amount: params.amount,
      sendAll: false,
    }

    // The wallet sends change to a fresh address of its own; it takes none it does not hold.
    if (params.changeAddress !== undefined && !isAccountAddress(account, params.changeAddress)) {
      throw new WalletRpcInvalidParamsError(
        'The change address is not this account’s.',
        { changeAddress: params.changeAddress },
        WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
      )
    }

    return {
      account,
      quotes: await transfers.quote(account, transfer, await transfers.speedRates(account)),
      transfer,
    }
  },
  spends: true,
})
