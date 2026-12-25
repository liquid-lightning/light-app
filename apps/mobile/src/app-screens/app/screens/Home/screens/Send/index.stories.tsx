import {
  type AccountHoldings,
  FEE_SPEEDS,
  LIQUID_FEE_SPEED_BLOCKS,
  type PayableRequest,
  type PaymentQuote,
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
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { appStory } from '@/storybook/app-story'
import { seedLightningOn } from '@/storybook/fixtures/lightning'
import { tokenOn } from '@/storybook/fixtures/token-network-ids'
import {
  type NetworkName,
  scopeOn,
  seedTokenNetworks,
  TOKEN_NETWORKS,
} from '@/storybook/fixtures/token-networks'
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

// What USDt costs in L-BTC, and the other way round: 1 USDt ≈ 1,000 sat.
const lbtcInUsdtQuote: PaymentQuote = {
  fromAssetId: usdtAssetIdFixture,
  ratePpm: '100000000000',
  feeBase: '0',
  tiers: [{ name: 'medium', ratePpm: '100500000000', fromAmount: '4020000000000' }],
}
const usdtInLbtcQuote: PaymentQuote = {
  fromAssetId: lbtcAssetIdFixture,
  ratePpm: '10',
  feeBase: '1000',
  tiers: [{ name: 'medium', ratePpm: '10', fromAmount: '12501000' }],
}

/** A Lightning request, filled in; paying it with the other asset is priced. */
function invoiceStory(request: PayableRequest, device?: () => void) {
  const recipient = request.kind === 'asset-invoice' ? request.wrapped : request.request

  return appStory({
    route: { pathname: '/send', params: { assetId: lbtcAssetIdFixture, recipient } },
    device,
    cache: client => {
      seedFormWithLightning(client)
      client.setQueryData(
        lightningQueries.paymentInput(liquidScopeFixture, recipient).queryKey,
        request,
      )
      client.setQueryData(
        lightningQueries.quote(liquidScopeFixture, { request, fromAssetId: usdtAssetIdFixture })
          .queryKey,
        lbtcInUsdtQuote,
      )
      for (const fromAssetId of [null, lbtcAssetIdFixture]) {
        client.setQueryData(
          lightningQueries.quote(liquidScopeFixture, { request, fromAssetId }).queryKey,
          usdtInLbtcQuote,
        )
      }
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

/** L-BTC to an address with some of it in Lightning and on the node: what the wallet can't send. */
export const NativeToAddress = appStory({
  route: {
    pathname: '/send',
    params: { assetId: lbtcAssetIdFixture, recipient: address, continues: 'true' },
  },
  cache: client => {
    seedFormWithLightning(client)
    client.setQueryData(lightningQueries.paymentInput(liquidScopeFixture, address).queryKey, {
      kind: 'address',
      address,
    })
    client.setQueryData(walletQueries.paymentInput(liquidScopeFixture, address).queryKey, {
      status: 'valid',
      request: reviewFixture.recipient,
    })
  },
})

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

/** Balances hidden: what is about to be paid shows all the same, whatever pays it. */
export const LightningInvoiceBalancesHidden = invoiceStory(invoiceFixture, () =>
  hiddenAmountsStore.useStore.setState({ isHidden: true }),
)

/** The invoice names no amount: the payer types it. */
export const LightningInvoiceAnyAmount = invoiceStory({ ...invoiceFixture, amount: null })

const offerFixture: PayableRequest = {
  kind: 'bolt12',
  what: 'offer',
  request:
    'lno1qgsyxjtl6luzd9t3pr62xr7eemp6awnejusgf6gw45q75vcfqqqqqqq2p32x2um5ypmx2cm5dae8x93pqthvwfzadd',
  amount: '15000000',
  description: 'Podcast tip',
  issuer: 'podcast.example',
}

/** A BOLT12 offer: who issued it, and no expiry. */
export const LightningOffer = invoiceStory(offerFixture)

export const LightningOfferAnyAmount = invoiceStory({ ...offerFixture, amount: null })

const tokenInvoiceFixture = {
  kind: 'asset-invoice' as const,
  wrapped: 'lnasset1qusdt25pjq8xz7pp58ad3e0p7e9w0h7d4m3q6u2v5s3c9l0k2j4h6g8f0d2s4a6z8x0c2q',
  bolt11,
  assetId: usdtAssetIdFixture,
  amount: '1250000000000',
  paymentHash: '7c2e91a4b5d6c7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e04bd',
}

/** An invoice priced in USDt: Automatic, or either asset. */
export const LightningTokenInvoice = invoiceStory(tokenInvoiceFixture)

/** USDt on eight networks, `recipient` pasted: a liquid address, one of Solana's, or an invoice. */
const networksStory = (recipient?: string, network?: NetworkName) =>
  appStory({
    route: {
      pathname: '/send',
      params: { assetId: tokenOn(network ?? 'Ethereum'), ...(recipient && { recipient }) },
    },
    cache: client => {
      seedTokenNetworks(client)
      if (recipient === undefined) return

      const isInvoice = recipient === tokenInvoiceFixture.wrapped
      const isKnownOn = (name: NetworkName) =>
        !isInvoice && (recipient === foreignAddress ? name === 'Solana' : name === 'Liquid')

      for (const name of TOKEN_NETWORKS) {
        const scope = scopeOn(name)
        const invoice = {
          ...tokenInvoiceFixture,
          assetId: tokenOn(name),
          amount: name === 'Ethereum' ? '12000000000' : '1200000000000',
        }

        client.setQueryData(
          walletQueries.paymentInput(scope, recipient).queryKey,
          isKnownOn(name)
            ? { status: 'valid', request: reviewFixture.recipient }
            : { status: 'invalid' },
        )
        client.setQueryData(lightningQueries.looksLikeRequest(scope, recipient).queryKey, isInvoice)
        client.setQueryData(
          lightningQueries.paymentInput(scope, recipient).queryKey,
          isInvoice ? invoice : { kind: 'invalid', reason: 'unrecognized' },
        )
        client.setQueryData(
          lightningQueries.quote(scope, { request: invoice, fromAssetId: null }).queryKey,
          usdtInLbtcQuote,
        )
      }
    },
  })

/** On several networks: which one is asked first, nothing picked. */
export const SeveralNetworks = networksStory()

/** An address of the network picked, with money of the token elsewhere. */
export const SeveralNetworksAddress = networksStory(address, 'Liquid')

/** An address of another network: refused, the network stays. */
export const SeveralNetworksWrongAddress = networksStory(foreignAddress, 'Ethereum')

/** An invoice paid by Lightning of the network picked. */
export const SeveralNetworksInvoice = networksStory(tokenInvoiceFixture.wrapped, 'Ethereum')

/** An invoice where Lightning is off: the way to turn it on. */
export const SeveralNetworksLightningOff = networksStory(tokenInvoiceFixture.wrapped, 'Arbitrum')

/** A scanned address with nothing picked: what to send is asked. */
export const ScannedAddress = appStory({
  route: { pathname: '/send', params: { recipient: address } },
  cache: seedForm,
})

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
