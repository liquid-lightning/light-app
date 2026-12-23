import {
  type AccountHoldings,
  FEE_SPEEDS,
  LIQUID_FEE_SPEED_BLOCKS,
  type PayableRequest,
  type PaymentRequestResult,
  type SendTransferResult,
  type TransferReview,
  WALLET_RPC_ERROR_REASONS,
  WalletRpcInvalidParamsError,
  WalletRpcResourceUnavailableError,
} from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import { walletMutations, walletQueries } from '@/api/modules/wallet'
import { assetReference } from '@/helpers/caip'
import { appStory } from '@/storybook/app-story'
import { seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  bitcoinScopeFixture,
  btcAssetIdFixture,
  FIXTURE_NOW,
  holdingsFixture,
  lbtcAssetIdFixture,
  liquidScopeFixture,
  seedHoldings,
  seedSelection,
  selectionFixture,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'
import { seedMutation, seedQueryError } from '@/storybook/query-cache'

import { seedLightningUnavailable, splitHoldingsFixture } from '../fixtures'

export default {} satisfies Meta

/** No source read yet: every network's first sync runs. */
const syncingHoldings: AccountHoldings = {
  ...holdingsFixture,
  chains: holdingsFixture.chains.map(chain => ({
    ...chain,
    sources: { onchain: { state: 'loading' }, lightning: null },
  })),
  assets: null,
}

/** Every source failed before reading anything. */
const failedHoldings: AccountHoldings = {
  ...syncingHoldings,
  chains: holdingsFixture.chains.map(chain => ({
    ...chain,
    sources: { onchain: { state: 'error', error: 'The server did not answer' }, lightning: null },
  })),
}

/** Every network read, nothing held. */
const emptyHoldings: AccountHoldings = { ...holdingsFixture, assets: [] }

const address =
  'tlq1qqw8re6enadhd82hk9m445kr78e7rlddcu58vypmk9mqa7e989ph30xe8yktmm2ewph2ftzj5zz8qnppyx2xsvvh5dtvxtlgjf'
const foreignAddress = 'TQrZ8tKfjpnmYtDcVnEgxW9Lbse4hUaP2k'
const bolt11 =
  'lntb400u1pjq8xz7pp58ad3e0p7e9w0h7d4m3q6u2v5s3c9l0k2j4h6g8f0d2s4a6z8x0c2qdq2f38xy6t5wvcqzzsxqyz5vq'

function seedForm(client: QueryClient) {
  seedSelection(client)
  seedHoldings(client, splitHoldingsFixture)
  seedLightningUnavailable(client)
}

function seedFormWithLightning(client: QueryClient) {
  seedForm(client)
  seedLightningOn(client)
}

const reviewFixture: TransferReview = {
  amount: '2500000000',
  assetId: usdtAssetIdFixture,
  quotes: FEE_SPEEDS.map(speed => ({
    amount: '2500000000',
    fee: '26',
    speed,
    family: 'liquid',
    details: { feeRateSatPerKvb: 100, targetBlocks: LIQUID_FEE_SPEED_BLOCKS[speed] },
  })),
  recipient: { address, family: 'liquid', details: { confidential: true } },
}

const sentTxid = 'a1f3c6e2b7d84f0e9c5a2b1d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f'

/** USDt to `recipient`, filled in; the core reads it as `parsed` and settles as given. */
function sendStory({
  recipient = address,
  parsed = { status: 'valid', request: reviewFixture.recipient },
  inspect = async () => reviewFixture,
  send = async () => ({ txid: sentTxid }),
}: {
  recipient?: string
  parsed?: PaymentRequestResult
  inspect?: () => Promise<TransferReview>
  send?: () => Promise<SendTransferResult>
} = {}) {
  return appStory({
    route: { pathname: '/send', params: { assetId: usdtAssetIdFixture, recipient } },
    cache: client => {
      seedForm(client)
      client.setQueryData(
        walletQueries.paymentInput(liquidScopeFixture, recipient).queryKey,
        parsed,
      )
      client.setQueryData(walletQueries.paymentInput(bitcoinScopeFixture, recipient).queryKey, {
        status: 'invalid',
      })
      seedMutation(client, walletMutations.inspectTransfer(), inspect)
      seedMutation(client, walletMutations.sendTransfer(), send)
    },
  })
}

const invoiceFixture: PayableRequest = {
  kind: 'bolt11',
  request: bolt11,
  amount: '40000000',
  description: 'Coffee',
  payee: '02f1a8c87607f415c8f22c00593002775941dea48869ce23096af27b0cfdcc0b69',
  expiresAt: FIXTURE_NOW + 3_600_000,
  paymentHash: '7c2e91a4b5d6c7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e04bd',
}

/** An L-BTC Lightning invoice, filled in. */
function invoiceStory(request: PayableRequest) {
  return appStory({
    route: { pathname: '/send', params: { assetId: lbtcAssetIdFixture, recipient: bolt11 } },
    cache: client => {
      seedFormWithLightning(client)
      client.setQueryData(
        lightningQueries.paymentInput(liquidScopeFixture, bolt11).queryKey,
        request,
      )
    },
  })
}

/** The recipient of the first asset, L-BTC. */
export const Default = appStory({ route: '/send', cache: seedForm })

/** The asset the route asks for; Lightning on: the recipient also takes a Lightning request. */
export const WithLightning = appStory({
  route: { pathname: '/send', params: { assetId: usdtAssetIdFixture } },
  cache: seedFormWithLightning,
})

/** To an address: the amount, its review and the receipt. */
export const ToAddress = sendStory()

const signetAddress = 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx'

/** A scanned Bitcoin address: past the recipient, straight to the amount, in BTC. */
export const ScannedBitcoinAddress = appStory({
  route: {
    pathname: '/send',
    params: { assetId: btcAssetIdFixture, recipient: signetAddress, continues: 'true' },
  },
  cache: client => {
    seedForm(client)
    client.setQueryData(walletQueries.paymentInput(bitcoinScopeFixture, signetAddress).queryKey, {
      status: 'valid',
      request: { address: signetAddress, family: 'bitcoin', details: {} },
    })
  },
})

export const UnknownAddress = sendStory({
  recipient: foreignAddress,
  parsed: { status: 'invalid' },
})

/** Enough USDt, no L-BTC for the network fee. */
export const FeeShortage = sendStory({
  inspect: async () => {
    throw new WalletRpcInvalidParamsError(
      'Not enough funds to cover the amount and the network fee.',
      { assetId: assetReference(lbtcAssetIdFixture), missingSats: '27' },
      WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
    )
  },
})

/** The broadcast failed without the network saying no. */
export const OutcomeUnknown = sendStory({
  send: async () => {
    throw new WalletRpcResourceUnavailableError(
      'Could not sign and broadcast the transfer.',
      { stage: 'broadcast' },
      WALLET_RPC_ERROR_REASONS.WALLET_TRANSFER_FAILED,
    )
  },
})

export const LightningInvoice = invoiceStory(invoiceFixture)

export const LightningInvoiceExpired = invoiceStory({
  ...invoiceFixture,
  expiresAt: FIXTURE_NOW - 3_600_000,
})

/** More than the channels can send. */
export const LightningInvoiceTooLarge = invoiceStory({ ...invoiceFixture, amount: '500000000' })

export const Loading = appStory({ route: '/send', cache: seedSelection })

export const Syncing = appStory({
  route: '/send',
  cache: client => {
    seedSelection(client)
    seedHoldings(client, syncingHoldings)
  },
})

export const SyncFailed = appStory({
  route: '/send',
  cache: client => {
    seedSelection(client)
    seedHoldings(client, failedHoldings)
  },
})

export const LoadFailed = appStory({
  route: '/send',
  cache: client => {
    seedSelection(client)
    seedQueryError(
      client,
      walletQueries.holdings(selectionFixture),
      new Error('The wallet is locked'),
    )
  },
})

export const NoAssets = appStory({
  route: '/send',
  cache: client => {
    seedSelection(client)
    seedHoldings(client, emptyHoldings)
  },
})
