import type { AddressLike, PsetLike } from '@repo/wallet-native'

import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcInvalidParamsError,
  WalletRpcResourceUnavailableError,
} from '../../../../../../wallet-rpc/errors'
import { TransactionRefusedError } from '../../../../../../wallet/sentTransactions'
import type { TransactionNote } from '../../../../../../wallet/types'
import type {
  LiquidAddressCheck,
  LiquidWalletAccount,
} from '../../../../application/backends/LiquidWalletBackend'
import type { LiquidSignedTransfer } from '../../../../application/backends/LiquidWalletBackend'
import { DEFAULT_FEE_RATE_SAT_PER_KVB } from '../../../../application/feeSpeeds'
import { LIQUID_MAINNET_CHAIN_ID } from '../../../../domain/LiquidChain'
import type {
  LiquidEstimateMaxSendParams,
  LiquidEstimateMaxSendResult,
  ParsedLiquidSendTransferParams,
  LiquidSendTransferResult,
  LiquidTransferFee,
  LiquidTransferQuote,
  LiquidTransferReview,
} from '../../../../domain/LiquidRpc'
import { toLiquidAssetId } from '../../../../domain/validation'
import { getLwkImplementation } from '../getLwkImplementation'
import { readWalletBalanceForAsset } from '../readWalletData'
import type { LiquidSentTransactions } from '../sentTransactions'

export async function inspectTransfer(
  account: LiquidWalletAccount,
  params: ParsedLiquidSendTransferParams,
  rawAssetId: string,
): Promise<LiquidTransferReview> {
  if (params.memo) {
    throw new WalletRpcInvalidParamsError(
      'Liquid transfer memos are not supported by this wallet backend yet.',
      { memo: params.memo },
      WALLET_RPC_ERROR_REASONS.UNSUPPORTED_MEMO,
    )
  }

  const recipientAddress = requireRecipientAddress(account, params.recipientAddress)

  return {
    accountIdentifier: account.accountIdentifier,
    amount: params.amount,
    assetId: toLiquidAssetId(account.chainId, rawAssetId),
    chainId: account.chainId,
    memo: params.memo,
    policyAssetId: account.policyAssetId,
    recipientAddress: recipientAddress.toString(),
    recipientConfidential: recipientAddress.isBlinded(),
  }
}

/** Whether `value` is an address this account's chain can pay, by the rules a transfer applies. */
export function parseAddress(account: LiquidWalletAccount, value: string): LiquidAddressCheck {
  const recipient = readRecipientAddress(account, value)

  if (recipient.status !== 'valid') return recipient

  return {
    address: recipient.address.toString(),
    isConfidential: recipient.address.isBlinded(),
    status: 'valid',
  }
}

export async function quoteTransfer(
  account: LiquidWalletAccount,
  params: ParsedLiquidSendTransferParams,
  rawAssetId: string,
  feeRateSatPerKvb: number,
): Promise<LiquidTransferQuote> {
  const pset = await buildTransfer(account, params, rawAssetId, feeRateSatPerKvb)
  const feeSats = feeOf(pset)
  const amount = isSendAll(account, params, rawAssetId)
    ? BigInt(
        readWalletBalanceForAsset(getLwkImplementation(account).wollet, account.rawPolicyAssetId),
      ) - feeSats
    : BigInt(params.amount)

  return { amount: amount.toString(), feeRateSatPerKvb, feeSats: feeSats.toString() }
}

export async function sendTransfer(
  sentTransactions: LiquidSentTransactions,
  account: LiquidWalletAccount,
  params: ParsedLiquidSendTransferParams,
  rawAssetId: string,
  fee?: LiquidTransferFee,
  note?: TransactionNote,
): Promise<LiquidSendTransferResult> {
  const { hex } = await signBuilt(
    account,
    await buildPricedTransfer(account, params, rawAssetId, fee),
  )

  return { txid: await broadcastTransfer(sentTransactions, account, hex, note) }
}

/** The transfer built at the fee it was reviewed at; refused if that fee no longer builds it. */
export async function buildPricedTransfer(
  account: LiquidWalletAccount,
  params: ParsedLiquidSendTransferParams,
  rawAssetId: string,
  fee?: LiquidTransferFee,
): Promise<PsetLike> {
  const pset = await buildTransfer(account, params, rawAssetId, fee?.feeRateSatPerKvb)

  if (fee !== undefined && feeOf(pset).toString() !== fee.feeSats) {
    throw new WalletRpcInvalidParamsError(
      'The network fee changed. Please review the transfer again.',
      { feeSats: fee.feeSats },
      WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
    )
  }

  return pset
}

export async function signTransfer(
  account: LiquidWalletAccount,
  psetBase64: string,
): Promise<LiquidSignedTransfer> {
  const { lwk } = getLwkImplementation(account)

  return signBuilt(account, new lwk.Pset(psetBase64))
}

/** Sends a signed transfer; see `SentTransactions.broadcast` for what a failure means. */
export async function broadcastTransfer(
  sentTransactions: LiquidSentTransactions,
  account: LiquidWalletAccount,
  hex: string,
  note?: TransactionNote,
): Promise<string> {
  try {
    return await sentTransactions.broadcast(account, hex, note)
  } catch (error) {
    if (error instanceof TransactionRefusedError) throw error

    throw transferFailure(error)
  }
}

async function signBuilt(
  account: LiquidWalletAccount,
  pset: PsetLike,
): Promise<LiquidSignedTransfer> {
  const { signer, wollet } = getLwkImplementation(account)

  try {
    const transaction = await (await wollet.finalize(await signer.sign(pset))).extractTx()

    return { hex: transaction.toString(), txid: transaction.txid().toString() }
  } catch (error) {
    throw transferFailure(error)
  }
}

function transferFailure(cause: unknown): WalletRpcResourceUnavailableError {
  const failure = new WalletRpcResourceUnavailableError(
    'Could not sign and broadcast the transfer.',
    undefined,
    WALLET_RPC_ERROR_REASONS.WALLET_TRANSFER_FAILED,
  )

  failure.cause = cause

  return failure
}

export async function estimateMaxSend(
  account: LiquidWalletAccount,
  params: LiquidEstimateMaxSendParams,
  rawAssetId: string,
): Promise<LiquidEstimateMaxSendResult> {
  if (rawAssetId !== account.rawPolicyAssetId) {
    return {
      feeSats: '0',
      maxAmount: readWalletBalanceForAsset(getLwkImplementation(account).wollet, rawAssetId),
    }
  }

  const quote = await quoteTransfer(
    account,
    { amount: '0', recipientAddress: params.recipientAddress, sendAll: true },
    rawAssetId,
    DEFAULT_FEE_RATE_SAT_PER_KVB,
  )
  const maxAmount = BigInt(quote.amount)

  return { feeSats: quote.feeSats, maxAmount: (maxAmount > 0n ? maxAmount : 0n).toString() }
}

async function buildTransfer(
  account: LiquidWalletAccount,
  params: ParsedLiquidSendTransferParams,
  rawAssetId: string,
  feeRateSatPerKvb: number | undefined,
): Promise<PsetLike> {
  const { lwk, network, wollet } = getLwkImplementation(account)
  const recipientAddress = requireRecipientAddress(account, params.recipientAddress)

  try {
    const amount = BigInt(params.amount)
    let builder = new lwk.TxBuilder(network)

    if (feeRateSatPerKvb !== undefined) {
      builder = builder.feeRate(feeRateSatPerKvb)
    }

    // LWK selects confidential coins only and spends every coin added here. Another asset's
    // explicit coins stay out: anyone can send some, and each one would raise the fee.
    const explicitCoins = wollet.explicitUtxos().filter(utxo => {
      const asset = utxo.unblinded().asset()

      return asset === rawAssetId || asset === account.rawPolicyAssetId
    })

    if (explicitCoins.length > 0) builder = builder.addExternalUtxos(explicitCoins)

    if (isSendAll(account, params, rawAssetId)) {
      const draining = builder.drainLbtcWallet()

      builder = recipientAddress.isBlinded()
        ? draining.drainLbtcTo(recipientAddress)
        : draining.drainLbtcToExplicit(recipientAddress)
    } else if (!recipientAddress.isBlinded()) {
      builder = builder.addExplicitRecipient(recipientAddress, amount, rawAssetId)
    } else if (rawAssetId === account.rawPolicyAssetId) {
      builder = builder.addLbtcRecipient(recipientAddress, amount)
    } else {
      builder = builder.addRecipient(recipientAddress, amount, rawAssetId)
    }

    return await builder.finish(wollet)
  } catch (error) {
    if (error instanceof WalletRpcInvalidParamsError) {
      throw error
    }

    const failure = lwk.LwkError.InsufficientFunds.instanceOf(error)
      ? new WalletRpcInvalidParamsError(
          'Not enough funds to cover the amount and the network fee.',
          { assetId: error.inner.assetId, missingSats: error.inner.missingSats.toString() },
          WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
        )
      : new WalletRpcResourceUnavailableError(
          'Could not build the transfer.',
          undefined,
          WALLET_RPC_ERROR_REASONS.WALLET_TRANSFER_FAILED,
        )

    failure.cause = error

    throw failure
  }
}

function feeOf(pset: PsetLike): bigint {
  return pset
    .outputs()
    .filter(output => output.scriptPubkey().bytes().length === 0)
    .reduce((total, output) => total + (output.amount() ?? 0n), 0n)
}

function isSendAll(
  account: LiquidWalletAccount,
  params: ParsedLiquidSendTransferParams,
  rawAssetId: string,
): boolean {
  return params.sendAll === true && rawAssetId === account.rawPolicyAssetId
}

type RecipientAddress =
  | { address: AddressLike; status: 'valid' }
  | { status: 'invalid' }
  | { status: 'wrong-network' }

function readRecipientAddress(account: LiquidWalletAccount, value: string): RecipientAddress {
  const { lwk } = getLwkImplementation(account)
  let address: AddressLike

  try {
    address = new lwk.Address(value)
  } catch {
    return { status: 'invalid' }
  }

  if (address.isMainnet() !== (account.chainId === LIQUID_MAINNET_CHAIN_ID)) {
    return { status: 'wrong-network' }
  }

  return { address, status: 'valid' }
}

function requireRecipientAddress(account: LiquidWalletAccount, value: string): AddressLike {
  const recipient = readRecipientAddress(account, value)

  if (recipient.status === 'invalid') {
    throw new WalletRpcInvalidParamsError(
      'Invalid Liquid recipient address.',
      { recipientAddress: value },
      WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
    )
  }

  if (recipient.status === 'wrong-network') {
    throw new WalletRpcInvalidParamsError(
      'Liquid recipient address network does not match the connected chain.',
      { chainId: account.chainId, recipientAddress: value },
      WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
    )
  }

  return recipient.address
}
