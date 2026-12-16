import { BITCOIN_SIGN_MESSAGE_PROTOCOLS, type BitcoinSignMessageProtocol } from '@repo/wallet-rpc'
import { z } from 'zod'

import {
  WALLET_RPC_ERROR_REASONS,
  type WalletRpcErrorReason,
  WalletRpcInvalidParamsError,
} from '../../../wallet-rpc/errors'

/** SIGHASH_ALL: what a signature commits to unless the dapp declares otherwise. */
export const SIGHASH_ALL = 1

/** The ECDSA sighash types a segwit v0 input may use (BIP-143). */
const ECDSA_SIGHASH_TYPES = [0x01, 0x02, 0x03, 0x81, 0x82, 0x83] as const

/**
 * Reown's `account`, the account's first external address. Optional: AppKit has sent requests
 * without one (reown-com/appkit#5590), which run on the session's default account.
 */
const accountSchema = z.string().min(1).optional()

export type ParsedBitcoinGetAccountAddressesParams = {
  account?: string
  intentions?: string[]
}

export type ParsedBitcoinSignMessageParams = {
  account?: string
  address?: string
  message: string
  protocol: BitcoinSignMessageProtocol
}

export type ParsedBitcoinSendTransferParams = {
  account?: string
  /** Sats, positive. */
  amount: bigint
  changeAddress?: string
  recipientAddress: string
}

export type ParsedBitcoinSignPsbtInput = {
  address: string
  index: number
  sighashTypes: number[]
}

export type ParsedBitcoinSignPsbtParams = {
  account?: string
  broadcast: boolean
  psbt: string
  signInputs: ParsedBitcoinSignPsbtInput[]
}

function parseWith<T>(
  schema: z.ZodType<T>,
  params: unknown,
  message: string,
  reason: WalletRpcErrorReason,
): T {
  const parsed = schema.safeParse(params ?? {})

  if (!parsed.success) {
    throw new WalletRpcInvalidParamsError(
      message,
      { issues: parsed.error.issues.map(({ message: issue, path }) => ({ issue, path })) },
      reason,
    )
  }

  return parsed.data
}

export function parseBitcoinGetAccountAddressesParams(
  params: unknown,
): ParsedBitcoinGetAccountAddressesParams {
  return parseWith(
    z.object({ account: accountSchema, intentions: z.array(z.string()).optional() }),
    params,
    'Invalid getAccountAddresses request.',
    WALLET_RPC_ERROR_REASONS.INVALID_PARAMS,
  )
}

export function parseBitcoinSignMessageParams(params: unknown): ParsedBitcoinSignMessageParams {
  const parsed = parseWith(
    z.object({
      account: accountSchema,
      address: z.string().min(1).optional(),
      message: z.string(),
      protocol: z.string().optional(),
    }),
    params,
    'Invalid signMessage request.',
    WALLET_RPC_ERROR_REASONS.INVALID_MESSAGE_SIGNING_REQUEST,
  )
  const protocols: readonly string[] = Object.values(BITCOIN_SIGN_MESSAGE_PROTOCOLS)
  const protocol = parsed.protocol ?? BITCOIN_SIGN_MESSAGE_PROTOCOLS.ECDSA

  if (!protocols.includes(protocol)) {
    throw new WalletRpcInvalidParamsError(
      'Unsupported Bitcoin message signing protocol.',
      { protocol, supportedProtocols: protocols },
      WALLET_RPC_ERROR_REASONS.UNSUPPORTED_MESSAGE_SIGNING_PROTOCOL,
    )
  }

  return { ...parsed, protocol: protocol as BitcoinSignMessageProtocol }
}

export function parseBitcoinSendTransferParams(params: unknown): ParsedBitcoinSendTransferParams {
  const { amount, memo, ...parsed } = parseWith(
    z.object({
      account: accountSchema,
      amount: z.string().regex(/^\d+$/u),
      changeAddress: z.string().min(1).optional(),
      memo: z.string().optional(),
      recipientAddress: z.string().min(1),
    }),
    params,
    'Invalid sendTransfer request.',
    WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
  )

  if (memo !== undefined && memo !== '') {
    throw new WalletRpcInvalidParamsError(
      'This wallet does not add OP_RETURN memos to Bitcoin transfers.',
      { memo },
      WALLET_RPC_ERROR_REASONS.UNSUPPORTED_MEMO,
    )
  }

  if (BigInt(amount) === 0n) {
    throw new WalletRpcInvalidParamsError(
      'The amount must be a positive number of sats.',
      { amount },
      WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
    )
  }

  return { ...parsed, amount: BigInt(amount) }
}

export function parseBitcoinSignPsbtParams(params: unknown): ParsedBitcoinSignPsbtParams {
  const parsed = parseWith(
    z.object({
      account: accountSchema,
      broadcast: z.boolean().optional(),
      psbt: z.string().min(1),
      signInputs: z
        .array(
          z.object({
            address: z.string().min(1),
            index: z.number().int().nonnegative(),
            sighashTypes: z.array(z.number().int()).min(1).optional(),
          }),
        )
        .min(1),
    }),
    params,
    'Invalid signPsbt request.',
    WALLET_RPC_ERROR_REASONS.INVALID_PSBT_REQUEST,
  )
  const indices = parsed.signInputs.map(({ index }) => index)

  if (new Set(indices).size !== indices.length) {
    throw new WalletRpcInvalidParamsError(
      'The dapp listed an input to sign more than once.',
      { indices },
      WALLET_RPC_ERROR_REASONS.INVALID_PSBT_REQUEST,
    )
  }

  const signInputs = parsed.signInputs.map(({ address, index, sighashTypes = [SIGHASH_ALL] }) => {
    const unknown = sighashTypes.find(
      type => !(ECDSA_SIGHASH_TYPES as readonly number[]).includes(type),
    )

    if (unknown !== undefined) {
      throw new WalletRpcInvalidParamsError(
        `The input at index ${index} declares sighash ${unknown}, which a P2WPKH input cannot use.`,
        { index, sighashType: unknown },
        WALLET_RPC_ERROR_REASONS.INVALID_PSBT_REQUEST,
      )
    }

    return { address, index, sighashTypes }
  })

  return {
    ...(parsed.account === undefined ? {} : { account: parsed.account }),
    broadcast: parsed.broadcast ?? false,
    psbt: parsed.psbt,
    signInputs,
  }
}
