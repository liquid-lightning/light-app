import { describe, expect, test } from 'bun:test'

import { WALLET_RPC_ERROR_CODES, WALLET_RPC_ERROR_REASONS } from '../../../wallet-rpc/errors'
import {
  parseBitcoinGetAccountAddressesParams,
  parseBitcoinSendTransferParams,
  parseBitcoinSignMessageParams,
  parseBitcoinSignPsbtParams,
} from './validation'

const ACCOUNT = 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu'

/** What `parse` throws for `params`. */
function refusal(parse: (params: unknown) => unknown, params: unknown): unknown {
  try {
    parse(params)
  } catch (error) {
    return error
  }

  throw new Error('Expected the params to be refused')
}

describe('the bip122 dapp methods', () => {
  test('getAccountAddresses runs without params, as AppKit has sent it', () => {
    expect(parseBitcoinGetAccountAddressesParams(undefined)).toEqual({})
    expect(
      parseBitcoinGetAccountAddressesParams({ account: ACCOUNT, intentions: ['payment'] }),
    ).toEqual({ account: ACCOUNT, intentions: ['payment'] })
  })

  test('signMessage signs ECDSA by default, BIP-322 on request, and nothing else', () => {
    expect(parseBitcoinSignMessageParams({ account: ACCOUNT, message: 'hi' })).toEqual({
      account: ACCOUNT,
      message: 'hi',
      protocol: 'ecdsa',
    })
    expect(parseBitcoinSignMessageParams({ message: 'hi', protocol: 'bip322' }).protocol).toBe(
      'bip322',
    )
    expect(
      refusal(parseBitcoinSignMessageParams, { message: 'hi', protocol: 'schnorr' }),
    ).toMatchObject({
      code: WALLET_RPC_ERROR_CODES.INVALID_PARAMS,
      data: { reason: WALLET_RPC_ERROR_REASONS.UNSUPPORTED_MESSAGE_SIGNING_PROTOCOL },
    })
    expect(refusal(parseBitcoinSignMessageParams, { account: ACCOUNT })).toMatchObject({
      data: { reason: WALLET_RPC_ERROR_REASONS.INVALID_MESSAGE_SIGNING_REQUEST },
    })
  })

  test('sendTransfer takes a positive sats amount and refuses an OP_RETURN memo', () => {
    expect(
      parseBitcoinSendTransferParams({
        account: ACCOUNT,
        amount: '123000000',
        recipientAddress: ACCOUNT,
      }),
    ).toEqual({ account: ACCOUNT, amount: 123_000_000n, recipientAddress: ACCOUNT })

    for (const amount of ['0', '1.5', '-1', 1]) {
      expect(
        refusal(parseBitcoinSendTransferParams, { amount, recipientAddress: ACCOUNT }),
      ).toMatchObject({ data: { reason: WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST } })
    }

    expect(
      refusal(parseBitcoinSendTransferParams, {
        amount: '1000',
        memo: '636861726c6579206c6f766573206865',
        recipientAddress: ACCOUNT,
      }),
    ).toMatchObject({ data: { reason: WALLET_RPC_ERROR_REASONS.UNSUPPORTED_MEMO } })
  })

  test('signPsbt lists each input once, with sighash ALL unless declared, and never broadcasts unasked', () => {
    expect(
      parseBitcoinSignPsbtParams({
        psbt: 'cHNidP8=',
        signInputs: [
          { address: ACCOUNT, index: 0 },
          { address: ACCOUNT, index: 2, sighashTypes: [0x83] },
        ],
      }),
    ).toEqual({
      broadcast: false,
      psbt: 'cHNidP8=',
      signInputs: [
        { address: ACCOUNT, index: 0, sighashTypes: [1] },
        { address: ACCOUNT, index: 2, sighashTypes: [0x83] },
      ],
    })

    for (const signInputs of [
      [],
      [
        { address: ACCOUNT, index: 0 },
        { address: ACCOUNT, index: 0 },
      ],
      [{ address: ACCOUNT, index: 0, sighashTypes: [0] }],
      [{ address: ACCOUNT, index: -1 }],
    ]) {
      expect(refusal(parseBitcoinSignPsbtParams, { psbt: 'cHNidP8=', signInputs })).toMatchObject({
        data: { reason: WALLET_RPC_ERROR_REASONS.INVALID_PSBT_REQUEST },
      })
    }
  })
})
