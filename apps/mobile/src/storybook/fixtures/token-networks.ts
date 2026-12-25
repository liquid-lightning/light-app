import {
  type AccountHoldings,
  type ActivityEntry,
  type AssetId,
  type ChainRecord,
  type ChainsState,
  type Holding,
  type HoldingsSourceState,
  LIQUID_NETWORK_KINDS,
  type LightningChannels,
  type WalletScope,
} from '@repo/wallet-core'
import { LIQUID_MAINNET_CHAIN_ID } from '@repo/wallet-rpc'
import type { QueryClient } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import { walletQueries } from '@/api/modules/wallet'

import { lbtcLightningAssetFixture, passiveOnStatusFixture, seedLightningOn } from './lightning'
import { networkIdOf, tokenOn } from './token-network-ids'
import {
  accountGroupFixture,
  FIXTURE_NOW,
  lbtcHoldingFixture,
  seedSelection,
  selectionFixture,
} from './wallet'

type Part = { wallet: number; node?: number; lightning?: number; send?: number; receive?: number }

/**
 * USDt on eight networks, 136 in all: 60 on Ethereum, 45 on Liquid, 31 on the rest; Lightning on
 * Ethereum and Liquid. Liquid is the only one the wallet has today: the others stand in as
 * networks of its family, some counting USDt in 6 decimals as they really do.
 */
const NETWORKS = {
  Ethereum: { coin: 'ETH', decimals: 6, wallet: 40, node: 0, lightning: 20, send: 20, receive: 30 },
  Liquid: { coin: 'L-BTC', decimals: 8, wallet: 25, node: 5, lightning: 15, send: 15, receive: 10 },
  Arbitrum: { coin: 'ETH', decimals: 6, wallet: 12 },
  Base: { coin: 'ETH', decimals: 6, wallet: 8 },
  Solana: { coin: 'SOL', decimals: 6, wallet: 5 },
  Polygon: { coin: 'POL', decimals: 6, wallet: 3 },
  Optimism: { coin: 'ETH', decimals: 6, wallet: 2 },
  'BNB Chain': { coin: 'BNB', decimals: 18, wallet: 1 },
} satisfies Record<string, Part & { coin: string; decimals: number }>

export type NetworkName = keyof typeof NETWORKS

export const TOKEN_NETWORKS = Object.keys(NETWORKS) as NetworkName[]

const chainOf = (name: NetworkName): ChainRecord => ({
  family: 'liquid',
  id: networkIdOf(name),
  name,
  settings: {
    backend: { url: 'https://node.example/api' },
    explorerUrl: 'https://explorer.example/',
    network: LIQUID_NETWORK_KINDS.MAINNET,
  },
})

export const scopeOn = (name: NetworkName): WalletScope => ({
  accountGroupId: accountGroupFixture.id,
  chainId: networkIdOf(name),
})

const units = (amount: number, decimals: number) =>
  (BigInt(Math.round(amount * 100)) * 10n ** BigInt(decimals - 2)).toString()

function usdtOn(name: NetworkName): Holding {
  const {
    decimals,
    wallet,
    node = 0,
    lightning,
    send = 0,
    receive = 0,
  }: Part & {
    decimals: number
  } = NETWORKS[name]
  const assetId = tokenOn(name)
  const msat = (amount: number) => `${units(amount, decimals)}000`
  const asset = { assetId, decimals, isNative: false, name: 'Tether USD', symbol: 'USDt' }

  return {
    ...asset,
    chainId: networkIdOf(name),
    family: 'liquid',
    positions: [
      {
        source: 'onchain',
        amount: units(wallet, decimals),
        asset: {
          ...asset,
          amount: units(wallet, decimals),
          family: 'liquid',
          details: { isNative: false, issuerDomain: 'tether.to', verified: true },
        },
      },
      ...(lightning === undefined
        ? []
        : [
            {
              source: 'lightning' as const,
              amount: units(node + lightning, decimals),
              amounts: {
                inChannels: msat(lightning),
                moving: '0',
                onNode: msat(node),
                onNodeConfirmed: msat(node),
                canSend: msat(send),
                canReceive: msat(receive),
              },
              custody: 'service' as const,
              hasChannel: true,
              price: null,
            },
          ]),
    ],
    pending: [],
    failed: [],
    total: units(wallet + node + (lightning ?? 0), decimals),
    actions: ['send', 'receive', 'topUp', ...(node > 0 ? (['withdraw'] as const) : [])],
  }
}

// Liquid's own coin: fees are paid in it, and Home has a second slide.
const lbtcAssetId: AssetId = `${LIQUID_MAINNET_CHAIN_ID}/elip144:6f0279e9ed041c3d710a9f57d0c02928416460c4b722ae3457a11eec381c526d`
const [lbtcOnchain] = lbtcHoldingFixture.positions
const lbtcOnLiquid: Holding = {
  ...lbtcHoldingFixture,
  assetId: lbtcAssetId,
  chainId: LIQUID_MAINNET_CHAIN_ID,
  positions:
    lbtcOnchain?.source === 'onchain'
      ? [{ ...lbtcOnchain, asset: { ...lbtcOnchain.asset, assetId: lbtcAssetId } }]
      : [],
  total: lbtcOnchain?.amount ?? '0',
  actions: ['send', 'receive'],
}

const readySource: HoldingsSourceState = {
  state: 'ready',
  syncedAt: FIXTURE_NOW,
  isRefreshing: false,
  error: null,
}

const entry = (
  name: NetworkName,
  amount: number,
  hoursAgo: number,
  digit: string,
): ActivityEntry => ({
  changes: [
    {
      amount: `${amount < 0 ? '-' : ''}${units(Math.abs(amount), NETWORKS[name].decimals)}`,
      assetId: tokenOn(name),
    },
  ],
  fee: '26',
  timestamp: Math.round(FIXTURE_NOW / 1000 - hoursAgo * 3600),
  txid: digit.repeat(64),
})

const ACTIVITY: Partial<Record<NetworkName, ActivityEntry[]>> = {
  Ethereum: [entry('Ethereum', 20, 1, 'a'), entry('Ethereum', 40, 150, 'b')],
  Liquid: [entry('Liquid', -5, 26, 'c'), entry('Liquid', 30, 120, 'd')],
}

const channelOn = (name: 'Ethereum' | 'Liquid'): LightningChannels => {
  const { decimals, lightning, send, receive } = NETWORKS[name]
  const msat = (amount: number) => `${units(amount, decimals)}000`

  return {
    open: [
      {
        id: `channel-${name}`,
        peerId: '03a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2',
        peerAlias: 'Swap service',
        peerConnected: true,
        assetId: tokenOn(name),
        state: 'normal',
        providerState: 'CHANNELD_NORMAL',
        ours: msat(lightning),
        total: msat(send + receive),
        spendable: msat(send),
        receivable: msat(receive),
        shortChannelId: '1234x5x0',
        fundingTxid: 'e'.repeat(64),
        opener: 'local',
        isPrivate: false,
        ourReserve: '0',
        feeBase: '1000',
        feePpm: 10,
      },
    ],
    closed: [],
  }
}

/** The networks of `names` shown, all but those turned off. */
const chainsFixture = (off: readonly NetworkName[] = []): ChainsState => ({
  chains: TOKEN_NETWORKS.map(chainOf),
  isTest: false,
  selected: TOKEN_NETWORKS.filter(name => !off.includes(name)).map(networkIdOf),
})

/**
 * The account with USDt on eight networks and what their pages read. `off`: turned off in
 * Settings; `unread`: their wallets still sync, or failed to with nothing read before.
 */
export function seedTokenNetworks(
  client: QueryClient,
  {
    off = [],
    unread = {},
    lightning = ['Ethereum', 'Liquid'],
  }: {
    off?: readonly NetworkName[]
    unread?: Partial<Record<NetworkName, 'loading' | 'error'>>
    lightning?: readonly NetworkName[]
  } = {},
) {
  const chains = chainsFixture(off)
  const shown = TOKEN_NETWORKS.filter(name => !off.includes(name))
  const read = shown.filter(name => unread[name] === undefined)
  const sourceOf = (name: NetworkName): HoldingsSourceState => {
    if (unread[name] === 'loading') return { state: 'loading' }
    if (unread[name] === 'error') return { state: 'error', error: 'The server did not answer' }

    return readySource
  }
  const holdings: AccountHoldings = {
    accountGroupId: accountGroupFixture.id,
    chains: shown.map(name => ({
      chainId: networkIdOf(name),
      family: 'liquid',
      sources: {
        onchain: sourceOf(name),
        lightning: lightning.includes(name) ? sourceOf(name) : null,
      },
    })),
    assets: read.flatMap(name => [...(name === 'Liquid' ? [lbtcOnLiquid] : []), usdtOn(name)]),
  }

  seedSelection(client, { chains })
  client.setQueryData(
    walletQueries.holdings({
      ...selectionFixture,
      selected: shown.map(name => ({ chain: chainOf(name), scope: scopeOn(name) })),
    }).queryKey,
    holdings,
  )
  client.setQueryData(walletQueries.dappSessions().queryKey, [])

  for (const name of TOKEN_NETWORKS) {
    const scope = scopeOn(name)
    const assetId = tokenOn(name)
    const isRead = unread[name] === undefined
    const items = isRead ? (ACTIVITY[name] ?? []) : []
    const base = { isScanned: isRead, nextCursor: null }

    client.setQueryData(walletQueries.heldTransactions(scope).queryKey, [])
    client.setQueryData(walletQueries.pendingTransfers(scope).queryKey, [])
    client.setQueryData(walletQueries.heldCount(scope).queryKey, off.includes(name) ? 2 : 1)
    client.setQueryData(walletQueries.activity(scope, assetId).queryKey, {
      pages: [{ ...base, items }],
      pageParams: [null],
    })
    // Every network offers Lightning; it is on where the example has some.
    seedLightningOn(client, {
      scope,
      availability: { available: true, isTestNetwork: false },
      passive: lightning.includes(name) ? passiveOnStatusFixture : { state: 'off' },
      assets: [
        {
          ...lbtcLightningAssetFixture,
          assetId: name === 'Liquid' ? lbtcAssetId : `${networkIdOf(name)}/slip44:0`,
          symbol: NETWORKS[name].coin,
          name: `${name} coin`,
        },
        {
          assetId,
          providerAssetId: 'usdt',
          symbol: 'USDt',
          name: 'Tether USD',
          precision: NETWORKS[name].decimals,
          isNative: false,
          price: null,
        },
      ],
    })
    client.setQueryData(lightningQueries.invoices(scope).queryKey, [])
    client.setQueryData(lightningQueries.activity(scope, assetId).queryKey, {
      pages: [
        {
          ...base,
          items: [
            ...(name === 'Ethereum' && isRead ? [coffeePayment(assetId)] : []),
            ...items.map(item => ({ source: 'wallet' as const, entry: item, node: null })),
          ],
        },
      ],
      pageParams: [null],
    })
    if (name === 'Ethereum' || name === 'Liquid') {
      client.setQueryData(lightningQueries.channels(scope).queryKey, channelOn(name))
    }
  }

  client.setQueryData(walletQueries.activity(scopeOn('Liquid'), lbtcAssetId).queryKey, {
    pages: [{ items: [], isScanned: true, nextCursor: null }],
    pageParams: [null],
  })
  client.setQueryData(
    lightningQueries.withdrawReview(scopeOn('Liquid'), {
      assetId: tokenOn('Liquid'),
      amount: { all: true },
    }).queryKey,
    {
      assetId: tokenOn('Liquid'),
      available: '500000000000',
      free: '500000000000',
      fee: '368000',
      reserve: null,
      feeBalance: '25000000',
      feeBalanceTopUp: null,
    },
  )
}

const coffeePayment = (assetId: AssetId) => ({
  source: 'lightning' as const,
  item: {
    kind: 'payment' as const,
    at: FIXTURE_NOW - 2 * 3_600_000,
    detail: {
      paymentHash: 'f'.repeat(64),
      status: 'complete' as const,
      assetId,
      amount: '3000000000',
      sent: '3000000000',
      fee: '0',
      preimage: null,
      destination: null,
      parts: null,
      createdAt: FIXTURE_NOW - 2 * 3_600_000,
      completedAt: FIXTURE_NOW - 2 * 3_600_000,
      description: 'Coffee',
      bolt11: null,
      bolt12: null,
      routing: false,
    },
  },
})
