import type { BitcoinTransaction } from '@repo/wallet-native'

import { WalletRpcInvalidParamsError } from '../../../wallet-rpc/errors'
import { DEFAULT_FEE_SPEED, type SpeedRate } from '../../../wallet/feeSpeeds'
import { atSendStage } from '../../../wallet/sendStage'
import type { ActivityEntry, AssetId } from '../../../wallet/types'
import type { ChainFamilyWallet, FamilyScope } from '../../ChainFamilyModule'
import { type BitcoinNative, nativeBitcoinNetwork } from '../adapters/bdk/BitcoinNative'
import type { BitcoinAccounts } from '../adapters/bdk/createBitcoinAccounts'
import {
  type BitcoinTransfers,
  requireBitcoinAsset,
  requireSats,
} from '../adapters/bdk/createBitcoinTransfers'
import type { BitcoinSentTransactions } from '../adapters/bdk/sentTransactions'
import { BITCOIN_FAMILY } from '../chains/BitcoinChainRecord'
import { BITCOIN_NATIVE_ASSET, bitcoinAssetId } from '../domain/BitcoinAsset'
import { readBitcoinPaymentUri } from '../domain/paymentUri'

const ACTIVITY_PAGE_SIZE = 25

export type BitcoinWalletDependencies = {
  accounts: BitcoinAccounts
  native: BitcoinNative
  sentTransactions: Pick<BitcoinSentTransactions, 'release' | 'signedFor'>
  transfers: BitcoinTransfers
}

/** A transaction as the activity of every family shows it: what it did to this account. */
function toActivityEntry(assetId: AssetId, transaction: BitcoinTransaction): ActivityEntry {
  const { confirmationTime, fee, received, sent, txid } = transaction

  return {
    changes: [{ amount: (received - sent).toString(), assetId }],
    // The account pays a fee only for what it spends; an incoming transaction costs it nothing.
    fee: sent > 0n ? (fee ?? 0n).toString() : '0',
    timestamp: confirmationTime === undefined ? null : Number(confirmationTime),
    txid,
  }
}

function readCursor(cursor: string | null): number {
  const offset = cursor === null ? 0 : Number.parseInt(cursor, 10)

  return Number.isInteger(offset) && offset >= 0 ? offset : 0
}

/** The rate a transfer goes at unless the person chose a quote. */
function defaultRateOf(rates: readonly SpeedRate[]): number {
  return rates.find(({ speed }) => speed === DEFAULT_FEE_SPEED)!.feeRateSatPerKvb
}

/** The Bitcoin family's wallet flows, for any account on any Bitcoin chain, on BDK. */
export function createBitcoinWallet({
  accounts,
  native,
  sentTransactions,
  transfers,
}: BitcoinWalletDependencies): ChainFamilyWallet<typeof BITCOIN_FAMILY> {
  const resolve = ({ accountGroupId, chain }: FamilyScope<typeof BITCOIN_FAMILY>) =>
    accounts.resolve(accountGroupId, chain)

  return {
    async activity(scope, { assetId, cursor }) {
      requireBitcoinAsset(scope.chain, assetId ?? undefined)

      const account = await resolve(scope)
      // Newest first, the unconfirmed ones before every confirmed one.
      const transactions = account.wallet.transactions()
      const offset = readCursor(cursor)
      const page = transactions.slice(offset, offset + ACTIVITY_PAGE_SIZE)
      const next = offset + page.length

      return {
        isScanned: accounts.isScanned(account),
        items: page.map(transaction =>
          toActivityEntry(bitcoinAssetId(scope.chain.id), transaction),
        ),
        nextCursor: next < transactions.length ? String(next) : null,
      }
    },

    async estimateMaxSend(scope, { assetId, recipientAddress }) {
      requireBitcoinAsset(scope.chain, assetId)

      const address = transfers.recipientOf(scope.chain, recipientAddress)
      const account = await resolve(scope)
      const rate = defaultRateOf(await transfers.speedRates(account))

      return accounts.serially(account, async () => {
        await accounts.sync(account)

        if (account.wallet.listUnspent().length === 0) return { fee: '0', maxAmount: '0' }

        try {
          const { amount, fee, psbt } = await transfers.build(
            account,
            { address, amount: 0n, sendAll: true },
            rate,
          )

          account.wallet.cancel(psbt)

          return { fee: fee.toString(), maxAmount: amount.toString() }
        } catch (error) {
          // The coins do not even pay their own fee: `build` refuses only what they cannot pay.
          if (error instanceof WalletRpcInvalidParamsError) return { fee: '0', maxAmount: '0' }

          throw error
        }
      })
    },

    heldTransactions: {
      list: ({ accountGroupId, chain }) => sentTransactions.signedFor(chain, accountGroupId),
      release: async (_scope, txid) => sentTransactions.release(txid),
    },

    async inspectTransfer(scope, { amount, assetId, recipientAddress, sendAll = false }) {
      requireBitcoinAsset(scope.chain, assetId)

      const address = transfers.recipientOf(scope.chain, recipientAddress)
      const sats = sendAll ? 0n : requireSats(amount)
      const account = await resolve(scope)
      const quotes = await transfers.quote(
        account,
        { address, amount: sats, sendAll },
        await transfers.speedRates(account),
      )

      return {
        amount,
        assetId: bitcoinAssetId(scope.chain.id),
        quotes,
        recipient: { address, details: {}, family: BITCOIN_FAMILY },
      }
    },

    async parsePaymentInput(scope, text) {
      const uri = readBitcoinPaymentUri(text)

      if (!uri) return { status: 'invalid' }

      const network = nativeBitcoinNetwork(native, scope.chain.settings.network)
      let wrongNetwork = false

      for (const candidate of uri.addresses) {
        let address: string

        try {
          address = native.bitcoinParseAddress(candidate, network).address
        } catch (error) {
          wrongNetwork ||= native.BitcoinError.WrongNetwork.instanceOf(error)
          continue
        }

        const { amount, label, lightning, message } = uri

        return {
          request: {
            address,
            details: {},
            family: BITCOIN_FAMILY,
            ...(amount === undefined ? {} : { amount }),
            ...(label === undefined ? {} : { label }),
            ...(lightning === undefined ? {} : { lightning }),
            ...(message === undefined ? {} : { message }),
          },
          status: 'valid',
        }
      }

      return { status: wrongNetwork ? 'wrong-network' : 'invalid' }
    },

    async receiveAddress(scope) {
      const account = await resolve(scope)

      return accounts.serially(account, async () => {
        // A wallet not scanned yet may not know which of its addresses were already paid.
        await accounts.ensureScanned(account)

        const { address, index } = account.wallet.nextUnusedAddress(native.BitcoinKeychain.External)

        await accounts.save(account)

        return { address, details: {}, family: BITCOIN_FAMILY, index }
      })
    },

    rebroadcast: (scope, signed) =>
      atSendStage('broadcast', async () => {
        const account = await resolve(scope)

        return {
          txid: await accounts.serially(account, () => transfers.broadcast(account, signed)),
        }
      }),

    async scanPortfolio(scope) {
      const account = await resolve(scope)
      const balance = await accounts.serially(account, async () => {
        await accounts.sync(account)

        return account.wallet.balance()
      })

      return {
        assets: [
          {
            amount: balance.total.toString(),
            assetId: bitcoinAssetId(scope.chain.id),
            decimals: BITCOIN_NATIVE_ASSET.decimals,
            details: {},
            family: BITCOIN_FAMILY,
            isNative: true,
            name: BITCOIN_NATIVE_ASSET.name,
            symbol: BITCOIN_NATIVE_ASSET.symbol,
          },
        ],
      }
    },

    async sendTransfer(
      scope,
      { amount, assetId, fee, recipientAddress, sendAll = false },
      onSigned,
    ) {
      const { account, input } = await atSendStage('build', async () => {
        requireBitcoinAsset(scope.chain, assetId)

        const transfer = {
          address: transfers.recipientOf(scope.chain, recipientAddress),
          amount: sendAll ? 0n : requireSats(amount),
          sendAll,
        }
        const resolved = await resolve(scope)

        return {
          account: resolved,
          input:
            fee === undefined
              ? { feeRateSatPerKvb: defaultRateOf(await transfers.speedRates(resolved)), transfer }
              : {
                  feeRateSatPerKvb: fee.details.feeRateSatPerKvb,
                  maxFee: BigInt(fee.fee),
                  transfer,
                },
        }
      })

      return { txid: await transfers.send(account, input, onSigned) }
    },
  }
}
