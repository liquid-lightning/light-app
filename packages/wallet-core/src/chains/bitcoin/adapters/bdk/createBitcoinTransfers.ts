import type { BitcoinPsbtLike } from '@repo/wallet-native'

import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcError,
  WalletRpcInvalidParamsError,
  WalletRpcResourceUnavailableError,
} from '../../../../wallet-rpc/errors'
import type { SpeedRate } from '../../../../wallet/feeSpeeds'
import { atSendStage } from '../../../../wallet/sendStage'
import { TransactionRefusedError } from '../../../../wallet/sentTransactions'
import type {
  AssetId,
  SignedTransfer,
  TransactionNote,
  TransferQuote,
} from '../../../../wallet/types'
import { BITCOIN_FAMILY, type BitcoinChainRecord } from '../../chains/BitcoinChainRecord'
import { bitcoinAssetId } from '../../domain/BitcoinAsset'
import { bitcoinSpeedRates } from '../../domain/feeSpeeds'
import type { BitcoinAccount } from './BitcoinAccount'
import { type BitcoinNative, nativeBitcoinNetwork } from './BitcoinNative'
import type { BitcoinAccounts } from './createBitcoinAccounts'
import type { BitcoinSentTransactions } from './sentTransactions'

/** A payment to one recipient: `amount` in sats, ignored by a send-all. */
export type BitcoinTransfer = { address: string; amount: bigint; sendAll: boolean }

/** A transfer built at one rate: what the recipient gets and what the network gets. */
export type BitcoinBuiltTransfer = { amount: bigint; fee: bigint; psbt: BitcoinPsbtLike }

export type BitcoinSendInput = {
  transfer: BitcoinTransfer
  feeRateSatPerKvb: number
  /** The fee the person reviewed: a build that pays more is refused. */
  maxFee?: bigint
  /** Which dapp or wallet feature the transaction is for. */
  note?: TransactionNote
}

/** Quoting, building, signing and broadcasting the account's own transfers. */
export type BitcoinTransfers = {
  /** `address` in its canonical form; rejects one that is not of the chain's network. */
  recipientOf: (chain: BitcoinChainRecord, address: string) => string
  /** The rate of each speed from the chain's Esplora; rejects when it cannot tell. */
  speedRates: (account: BitcoinAccount) => Promise<SpeedRate[]>
  /**
   * The unsigned transfer at `feeRateSatPerKvb`, signaling RBF, its change (if any) on a fresh
   * change address it reserves: `account.wallet.cancel` it unless it is broadcast. Rejects with a
   * `WalletRpcInvalidParamsError` only for what the coins cannot pay (`missingSats` when they do
   * not cover the amount and the fee). Run it within `accounts.serially`.
   */
  build: (
    account: BitcoinAccount,
    transfer: BitcoinTransfer,
    feeRateSatPerKvb: number,
  ) => Promise<BitcoinBuiltTransfer>
  /** The transfer quoted at each of `rates`, after a scan of the account. */
  quote: (
    account: BitcoinAccount,
    transfer: BitcoinTransfer,
    rates: readonly SpeedRate[],
  ) => Promise<TransferQuote<typeof BITCOIN_FAMILY>[]>
  /**
   * Scans, builds, signs (handing the signed transaction to `onSigned`) and broadcasts, one
   * transfer of the account at a time. Rejects with a `WalletRpcError` whose `data.stage` names
   * the failed step (`SendTransferStage`).
   */
  send: (
    account: BitcoinAccount,
    input: BitcoinSendInput,
    onSigned?: (signed: SignedTransfer) => void,
  ) => Promise<string>
  /**
   * Broadcasts a signed transaction, again or for the first time, and saves the wallet that now
   * holds it. A `TransactionRefusedError` means it was not sent; after any other failure it may
   * have been, and its coins stay held as if it was. Run it within `accounts.serially`.
   */
  broadcast: (
    account: BitcoinAccount,
    signed: SignedTransfer,
    note?: TransactionNote,
  ) => Promise<string>
}

/** Refuses an asset other than the chain's coin, the only one a Bitcoin chain holds. */
export function requireBitcoinAsset(chain: BitcoinChainRecord, assetId: AssetId | undefined): void {
  if (assetId !== undefined && assetId !== bitcoinAssetId(chain.id)) {
    throw new WalletRpcInvalidParamsError(
      'A Bitcoin chain holds only its own coin.',
      { assetId, chainId: chain.id },
      WALLET_RPC_ERROR_REASONS.INVALID_ASSET_ID,
    )
  }
}

/** `amount` in sats: a positive integer. */
export function requireSats(amount: string): bigint {
  if (!/^\d+$/u.test(amount) || BigInt(amount) === 0n) {
    throw new WalletRpcInvalidParamsError(
      'The amount must be a positive number of sats.',
      { amount },
      WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
    )
  }

  return BigInt(amount)
}

export function createBitcoinTransfers({
  accounts,
  native,
  sentTransactions,
}: {
  accounts: Pick<BitcoinAccounts, 'save' | 'serially' | 'sync' | 'withSigner'>
  native: BitcoinNative
  sentTransactions: Pick<BitcoinSentTransactions, 'broadcast'>
}): BitcoinTransfers {
  const buildFailure = (error: unknown): WalletRpcError => {
    const { BitcoinError } = native
    const failure = BitcoinError.InsufficientFunds.instanceOf(error)
      ? new WalletRpcInvalidParamsError(
          'Not enough funds to cover the amount and the network fee.',
          { missingSats: (error.inner.needed - error.inner.available).toString() },
          WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
        )
      : BitcoinError.Dust.instanceOf(error)
        ? new WalletRpcInvalidParamsError(
            'The amount is too small to send on the network.',
            undefined,
            WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
          )
        : new WalletRpcResourceUnavailableError(
            'Could not build the transfer.',
            undefined,
            WALLET_RPC_ERROR_REASONS.WALLET_TRANSFER_FAILED,
          )

    failure.cause = error

    return failure
  }

  const build: BitcoinTransfers['build'] = async (
    account,
    { address, amount, sendAll },
    feeRateSatPerKvb,
  ) => {
    let psbt: BitcoinPsbtLike

    try {
      psbt = await account.wallet.buildSend({
        feeRateSatPerKvb: BigInt(feeRateSatPerKvb),
        recipients: [{ address, amount: sendAll ? 0n : amount }],
        sendAll,
      })
    } catch (error) {
      throw buildFailure(error)
    }

    // A send-all's one output is the recipient's: whatever the fee left of the coins.
    const delivered = sendAll
      ? account.wallet.psbtDetails(psbt).outputs.reduce((sum, output) => sum + output.amount, 0n)
      : amount

    return { amount: delivered, fee: psbt.fee(), psbt }
  }

  const broadcast: BitcoinTransfers['broadcast'] = async (account, signed, note) => {
    let txid: string

    try {
      txid = await sentTransactions.broadcast(account, signed, note)
    } catch (error) {
      if (error instanceof WalletRpcError) throw error

      const failure = new WalletRpcResourceUnavailableError(
        'Could not broadcast the transfer.',
        undefined,
        WALLET_RPC_ERROR_REASONS.WALLET_TRANSFER_FAILED,
      )

      failure.cause = error

      throw failure
    }

    await accounts.save(account)

    return txid
  }

  return {
    broadcast,

    build,

    quote: (account, transfer, rates) =>
      accounts.serially(account, async () => {
        await accounts.sync(account)

        const quotes: TransferQuote<typeof BITCOIN_FAMILY>[] = []

        // One at a time: each build reserves a change address its cancel releases.
        for (const { feeRateSatPerKvb, speed, targetBlocks } of rates) {
          const built = await build(account, transfer, feeRateSatPerKvb)

          account.wallet.cancel(built.psbt)
          quotes.push({
            amount: built.amount.toString(),
            details: { feeRateSatPerKvb, targetBlocks },
            family: BITCOIN_FAMILY,
            fee: built.fee.toString(),
            speed,
          })
        }

        return quotes
      }),

    recipientOf(chain, address) {
      try {
        return native.bitcoinParseAddress(
          address,
          nativeBitcoinNetwork(native, chain.settings.network),
        ).address
      } catch (error) {
        const failure = new WalletRpcInvalidParamsError(
          native.BitcoinError.WrongNetwork.instanceOf(error)
            ? `The recipient address is not an address of ${chain.name}.`
            : 'Invalid Bitcoin recipient address.',
          { recipientAddress: address },
          WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
        )

        failure.cause = error

        throw failure
      }
    },

    send: (account, { feeRateSatPerKvb, maxFee, note, transfer }, onSigned) =>
      accounts.serially(account, async () => {
        const { psbt } = await atSendStage('build', async () => {
          await accounts.sync(account)

          const built = await build(account, transfer, feeRateSatPerKvb)

          // Coin selection may pick other coins than the review did: never at a higher fee.
          if (maxFee !== undefined && built.fee > maxFee) {
            account.wallet.cancel(built.psbt)

            throw new WalletRpcInvalidParamsError(
              'The network fee changed. Please review the transfer again.',
              { fee: maxFee.toString() },
              WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
            )
          }

          return built
        })
        const signed = await atSendStage('sign', async () => {
          try {
            return await accounts.withSigner(account, async signer => {
              const finalized = await signer.signPsbt(psbt, undefined, undefined)

              return { hex: finalized.extractTxHex(), txid: finalized.txid() }
            })
          } catch (error) {
            account.wallet.cancel(psbt)

            throw error
          }
        })

        onSigned?.(signed)

        return atSendStage('broadcast', async () => {
          try {
            return await broadcast(account, signed, note)
          } catch (error) {
            // Refused: it was never sent, so its change address is free again.
            if (error instanceof TransactionRefusedError) account.wallet.cancel(psbt)

            throw error
          }
        })
      }),

    async speedRates(account) {
      try {
        return bitcoinSpeedRates(await account.client.feeEstimates())
      } catch (error) {
        const failure = new WalletRpcResourceUnavailableError(
          'Could not read the network fee estimates.',
          { chainId: account.chain.id },
          WALLET_RPC_ERROR_REASONS.RESOURCE_UNAVAILABLE,
        )

        failure.cause = error

        throw failure
      }
    },
  }
}
