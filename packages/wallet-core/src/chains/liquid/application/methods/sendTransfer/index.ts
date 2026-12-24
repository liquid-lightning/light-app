import { confirmationAccountOf } from '../../../../../accounts/accountGroups'
import { transferChanges } from '../../../../../shared/TransactionReceipt'
import { createWalletMethod } from '../../../../../wallet-methods/createWalletMethod'
import { SEND_TRANSFER_ACTION } from '../../../../../wallet/activityActions'
import { chosenSpeed } from '../../../../../wallet/feeSpeeds'
import { liquidChainLabel } from '../../../chains/LiquidChainRecord'
import type { ParsedLiquidAssetId } from '../../../domain/LiquidAsset'
import {
  LIQUID_WALLET_RPC_METHODS,
  type ParsedLiquidSendTransferParams,
  type LiquidSendTransferResult,
  type LiquidTransferReview,
} from '../../../domain/LiquidRpc'
import { parseLiquidSendTransferParams } from '../../../domain/validation'
import type { LiquidWalletAccount } from '../../backends/LiquidWalletBackend'
import { readKnownAssets, transactionReceipt } from '../../confirmationFacts'
import { resolveDappAccount } from '../../dappAccountScope'
import {
  type LiquidFeeRateContext,
  liquidFeeRateReader,
  quoteTransferSpeeds,
  readSpeedRates,
  type SpeedQuote,
} from '../../feeSpeeds'
import type { LiquidRpcMethodContext } from '../../LiquidRpcContext'
import { resolveRequestedAsset } from '../../requestedAsset'
import { SEND_TRANSFER_CONFIRMATION_KIND, type SendTransferConfirmationData } from './confirmation'

export type LiquidSendTransferContext = LiquidRpcMethodContext & LiquidFeeRateContext

type LiquidSendTransferMethodReview = {
  account: LiquidWalletAccount
  quotes: SpeedQuote[]
  requestedAsset: ParsedLiquidAssetId
  transfer: LiquidTransferReview
}

export const sendLiquidTransfer = createWalletMethod<
  ParsedLiquidSendTransferParams,
  LiquidSendTransferContext,
  LiquidSendTransferMethodReview,
  LiquidSendTransferResult
>({
  confirmation: async ({ context, review }) => ({
    confirmLabel: 'Send',
    data: {
      ...confirmationAccountOf(
        context.keyManagerState.accountModel,
        review.account.accountGroupId,
        review.account.accountGroupIndex ?? 0,
      ),
      assetId: review.requestedAsset.rawAssetId,
      assets: await readKnownAssets(context, review.account),
      feeAssetId: review.account.rawPolicyAssetId,
      kind: SEND_TRANSFER_CONFIRMATION_KIND,
      network: liquidChainLabel(context.chain),
      review: {
        quotes: review.quotes,
        recipientAddress: review.transfer.recipientAddress,
        recipientConfidential: review.transfer.recipientConfidential,
      },
    } satisfies SendTransferConfirmationData,
    title: 'Send a transfer?',
  }),
  execute: ({ choice, context, params, review }) => {
    const quote = chosenQuote(review, choice)

    return context.walletBackend.sendTransfer(
      review.account,
      params,
      review.requestedAsset.rawAssetId,
      { feeRateSatPerKvb: quote.feeRateSatPerKvb, feeSats: quote.feeSats },
      { action: SEND_TRANSFER_ACTION, origin: context.requester?.verified.origin ?? '' },
    )
  },
  id: LIQUID_WALLET_RPC_METHODS.SEND_TRANSFER,
  parse: parseLiquidSendTransferParams,
  receipt: ({ choice, context, result, review }) => {
    const { amount, feeSats } = chosenQuote(review, choice)

    return transactionReceipt(context, review.account, {
      changes: transferChanges({
        amount,
        asset: review.requestedAsset.rawAssetId,
        feeAsset: review.account.rawPolicyAssetId,
        feeSats,
      }),
      feeSats,
      txid: result.txid,
    })
  },
  review: async ({ context, params }) => {
    const account = await resolveDappAccount(context, params.account)
    const requestedAsset = resolveRequestedAsset(params.assetId, account)

    await context.walletBackend.syncAccount(account)

    const transfer = await context.walletBackend.inspectTransfer(
      account,
      params,
      requestedAsset.rawAssetId,
    )
    const quotes = await quoteTransferSpeeds(
      context.walletBackend,
      account,
      params,
      requestedAsset.rawAssetId,
      await readSpeedRates(liquidFeeRateReader(context.chain, context.http)),
    )

    return { account, quotes, requestedAsset, transfer }
  },
  spends: true,
})

function chosenQuote(review: LiquidSendTransferMethodReview, choice: unknown): SpeedQuote {
  const speed = chosenSpeed(choice)

  return review.quotes.find(candidate => candidate.speed === speed)!
}
