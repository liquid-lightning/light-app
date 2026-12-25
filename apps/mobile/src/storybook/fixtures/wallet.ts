import {
  BITCOIN_NETWORK_KINDS,
  LIQUID_NETWORK_KINDS,
  LIQUID_TESTNET_CHAIN_ID,
  type AccountGroupRecord,
  type AccountHoldings,
  type AccountsState,
  type ChainRecord,
  type ChainsState,
  type Holding,
  type WalletScope,
} from '@repo/wallet-core'
import { BITCOIN_SIGNET_CHAIN_ID } from '@repo/wallet-rpc'
import type { QueryClient } from '@tanstack/react-query'

import { type WalletSelection, walletQueries } from '@/api/modules/wallet'

/**
 * The moment the stories loaded: fixture times are relative to it, so a story's "synced just
 * now" or "2 days ago" reads the same whenever it is opened.
 */
export const FIXTURE_NOW = Date.now()

export const walletFixture = {
  id: 'wallet:storybook' as const,
  createdAt: FIXTURE_NOW - 30 * 24 * 3600_000,
  imported: false,
  nextAccountName: 'Account 3',
  phraseWordCount: 12,
}

export const accountGroupFixture: AccountGroupRecord = {
  chainAccountIds: [],
  createdAt: walletFixture.createdAt,
  groupIndex: 0,
  id: 'account-group:storybook-1',
  kind: 'multichain',
  name: 'Account 1',
  updatedAt: walletFixture.createdAt,
  walletId: walletFixture.id,
}

export const secondAccountGroupFixture: AccountGroupRecord = {
  ...accountGroupFixture,
  groupIndex: 1,
  id: 'account-group:storybook-2',
  name: 'Savings',
}

export const accountsFixture: AccountsState = {
  accountGroups: [accountGroupFixture, secondAccountGroupFixture],
  selectedAccountGroupId: accountGroupFixture.id,
  wallets: [walletFixture],
}

export const importedWalletFixture = {
  id: 'wallet:storybook-imported' as const,
  createdAt: walletFixture.createdAt + 7 * 24 * 3600_000,
  imported: true,
  nextAccountName: 'Account 2',
  phraseWordCount: 24,
}

export const importedAccountGroupFixture: AccountGroupRecord = {
  chainAccountIds: [],
  createdAt: importedWalletFixture.createdAt,
  groupIndex: 0,
  id: 'account-group:storybook-imported',
  kind: 'multichain',
  name: 'Imported',
  updatedAt: importedWalletFixture.createdAt,
  walletId: importedWalletFixture.id,
}

/** Two recovery phrases on the device: the created one and an imported one. */
export const severalWalletsAccountsFixture: AccountsState = {
  accountGroups: [...accountsFixture.accountGroups, importedAccountGroupFixture],
  selectedAccountGroupId: accountsFixture.selectedAccountGroupId,
  wallets: [...accountsFixture.wallets, importedWalletFixture],
}

const DAY_MS = 24 * 3600_000

/** Five phrases with three accounts each, named as the wallet names them. */
export const manyAccountsFixture: AccountsState = {
  ...accountsFixture,
  accountGroups: [
    ...accountsFixture.accountGroups,
    { ...accountGroupFixture, groupIndex: 2, id: 'account-group:storybook-3', name: 'Account 3' },
    ...[2, 3, 4, 5].flatMap(phrase =>
      ['Imported account', 'Account 2', 'Account 3'].map((name, groupIndex) => ({
        ...accountGroupFixture,
        groupIndex,
        id: `account-group:storybook-${phrase}-${groupIndex}` as const,
        name,
        walletId: `wallet:storybook-${phrase}` as const,
      })),
    ),
  ],
  wallets: [
    ...accountsFixture.wallets,
    ...[2, 3, 4, 5].map(phrase => ({
      ...importedWalletFixture,
      id: `wallet:storybook-${phrase}` as const,
      createdAt: importedWalletFixture.createdAt + phrase * DAY_MS,
      nextAccountName: 'Account 4',
    })),
  ],
}

export const liquidTestnetFixture: ChainRecord = {
  family: 'liquid',
  id: LIQUID_TESTNET_CHAIN_ID,
  name: 'Liquid Testnet',
  settings: {
    backend: { url: 'https://waterfalls.liquidwebwallet.org/liquidtestnet/api', waterfalls: true },
    explorerUrl: 'https://blockstream.info/liquidtestnet/',
    network: LIQUID_NETWORK_KINDS.TESTNET,
  },
}

export const bitcoinSignetFixture: ChainRecord = {
  family: 'bitcoin',
  id: BITCOIN_SIGNET_CHAIN_ID,
  name: 'Bitcoin Signet',
  settings: {
    esploraUrl: 'https://blockstream.info/signet/api',
    explorerUrl: 'https://blockstream.info/signet/',
    network: BITCOIN_NETWORK_KINDS.SIGNET,
  },
}

export const chainsFixture: ChainsState = {
  chains: [liquidTestnetFixture, bitcoinSignetFixture],
  isTest: true,
  selected: [liquidTestnetFixture.id, bitcoinSignetFixture.id],
}

export const liquidScopeFixture: WalletScope = {
  accountGroupId: accountGroupFixture.id,
  chainId: liquidTestnetFixture.id,
}

export const bitcoinScopeFixture: WalletScope = {
  accountGroupId: accountGroupFixture.id,
  chainId: bitcoinSignetFixture.id,
}

/** What `useWalletSelection` returns for `accountsFixture` and `chainsFixture`. */
export const selectionFixture: WalletSelection = {
  accountGroup: accountGroupFixture,
  accountGroups: accountsFixture.accountGroups,
  chains: chainsFixture.chains,
  isTest: chainsFixture.isTest,
  selected: [
    { chain: liquidTestnetFixture, scope: liquidScopeFixture },
    { chain: bitcoinSignetFixture, scope: bitcoinScopeFixture },
  ],
}

export const lbtcAssetIdFixture = `${LIQUID_TESTNET_CHAIN_ID}/elip144:144c654344aa716d6f3abcc1ca90e5641e4e2a7f633bc09fe3baf64585819a49`
export const usdtAssetIdFixture = `${LIQUID_TESTNET_CHAIN_ID}/elip144:b612eb46313a2cd6ebabd8b7a8eed5696e29898b87a43bff41c94f51acef9d73`
export const btcAssetIdFixture = `${BITCOIN_SIGNET_CHAIN_ID}/slip44:0`

export const lbtcHoldingFixture: Holding = {
  assetId: lbtcAssetIdFixture,
  chainId: liquidTestnetFixture.id,
  family: 'liquid',
  symbol: 'L-BTC',
  name: 'Liquid Bitcoin',
  decimals: 8,
  isNative: true,
  positions: [
    {
      source: 'onchain',
      amount: '1250000',
      asset: {
        amount: '1250000',
        assetId: lbtcAssetIdFixture,
        decimals: 8,
        isNative: true,
        name: 'Liquid Bitcoin',
        symbol: 'L-BTC',
        family: 'liquid',
        details: { isNative: true, issuerDomain: null, verified: true },
      },
    },
    {
      source: 'lightning',
      amount: '400000',
      amounts: {
        inChannels: '350000000',
        moving: '0',
        onNode: '50000000',
        onNodeConfirmed: '50000000',
        canSend: '340000000',
        canReceive: '160000000',
      },
      custody: 'service',
      hasChannel: true,
      price: null,
    },
  ],
  pending: [],
  failed: [],
  total: '1650000',
  actions: ['send', 'receive', 'topUp', 'withdraw'],
}

export const usdtHoldingFixture: Holding = {
  assetId: usdtAssetIdFixture,
  chainId: liquidTestnetFixture.id,
  family: 'liquid',
  symbol: 'USDt',
  name: 'Tether USD',
  decimals: 8,
  isNative: false,
  positions: [
    {
      source: 'onchain',
      amount: '2500000000',
      asset: {
        amount: '2500000000',
        assetId: usdtAssetIdFixture,
        decimals: 8,
        isNative: false,
        name: 'Tether USD',
        symbol: 'USDt',
        family: 'liquid',
        details: { isNative: false, issuerDomain: 'tether.to', verified: true },
      },
    },
  ],
  pending: [],
  failed: [],
  total: '2500000000',
  actions: ['send', 'receive', 'topUp'],
}

export const btcHoldingFixture: Holding = {
  assetId: btcAssetIdFixture,
  chainId: bitcoinSignetFixture.id,
  family: 'bitcoin',
  symbol: 'BTC',
  name: 'Bitcoin',
  decimals: 8,
  isNative: true,
  positions: [
    {
      source: 'onchain',
      amount: '830000',
      asset: {
        amount: '830000',
        assetId: btcAssetIdFixture,
        decimals: 8,
        isNative: true,
        name: 'Bitcoin',
        symbol: 'BTC',
        family: 'bitcoin',
        details: {},
      },
    },
  ],
  pending: [],
  failed: [],
  total: '830000',
  actions: ['send', 'receive'],
}

/** An issued Liquid asset anyone could have sent, named by the registry or by nothing. */
const foreignHolding = ({
  id,
  symbol,
  name,
  amount,
  decimals,
  issuerDomain,
}: {
  id: string
  symbol: string
  name: string
  amount: string
  decimals: number
  issuerDomain: string | null
}): Holding => {
  const assetId = `${LIQUID_TESTNET_CHAIN_ID}/elip144:${id}` as const
  const isListed = issuerDomain !== null

  return {
    assetId,
    chainId: liquidTestnetFixture.id,
    family: 'liquid',
    symbol,
    name,
    decimals,
    isNative: false,
    positions: [
      {
        source: 'onchain',
        amount,
        asset: {
          amount,
          assetId,
          decimals,
          isNative: false,
          name,
          symbol,
          family: 'liquid',
          details: { isNative: false, issuerDomain, verified: isListed },
        },
      },
    ],
    pending: [],
    failed: [],
    total: amount,
    actions: ['send', 'receive'],
  }
}

/** Named by the registry only. */
export const listedHoldingFixture = foreignHolding({
  id: '4d8e1c5b7a9f3e2d6c0b8a7f5e4d3c2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f7e6d',
  symbol: 'AXN',
  name: 'Axion',
  amount: '120000000000',
  decimals: 8,
  issuerDomain: 'axion.example',
})

/** Named by the registry with USDt's ticker, and not USDt. */
export const sameTickerHoldingFixture = foreignHolding({
  id: '7c1f9a3e5d2b8c6f4a0e1d9b7c5a3f2e8d6b4c0a1f9e7d5c3b2a8f6e4d0c1b9a',
  symbol: 'USDt',
  name: 'USDt',
  amount: '50000000000',
  decimals: 8,
  issuerDomain: 'tether.example',
})

/** In no registry: the core names it by its short id, in raw units. */
export const unlistedHoldingFixture = foreignHolding({
  id: '9f3c1a027bd441e8c09a55126ef088a1d3b720c4f9156a3e07cc9d81e45077b2',
  symbol: '9f3c1a…77b2',
  name: '9f3c1a…77b2',
  amount: '1000000',
  decimals: 0,
  issuerDomain: null,
})

/** USDt spent to the last unit: the wallet keeps listing it for its history. */
export const spentHoldingFixture: Holding = {
  ...usdtHoldingFixture,
  positions: usdtHoldingFixture.positions.map(position =>
    position.source === 'onchain'
      ? { ...position, amount: '0', asset: { ...position.asset, amount: '0' } }
      : position,
  ),
  total: '0',
  actions: ['send', 'receive'],
}

const readySource = {
  state: 'ready',
  syncedAt: FIXTURE_NOW,
  isRefreshing: false,
  error: null,
} as const

export const holdingsFixture: AccountHoldings = {
  accountGroupId: accountGroupFixture.id,
  chains: [
    {
      chainId: liquidTestnetFixture.id,
      family: 'liquid',
      sources: { onchain: readySource, lightning: readySource },
    },
    {
      chainId: bitcoinSignetFixture.id,
      family: 'bitcoin',
      sources: { onchain: readySource, lightning: null },
    },
  ],
  assets: [lbtcHoldingFixture, usdtHoldingFixture, btcHoldingFixture],
}

/** The holdings with a token the registry names, a copy of USDt's ticker, and an unlisted one. */
export const withOtherTokensFixture: AccountHoldings = {
  ...holdingsFixture,
  assets: [
    lbtcHoldingFixture,
    usdtHoldingFixture,
    sameTickerHoldingFixture,
    listedHoldingFixture,
    unlistedHoldingFixture,
    btcHoldingFixture,
  ],
}

/** The selected account and networks: what every page under the wallet selection guard needs. */
export function seedSelection(
  client: QueryClient,
  { accounts = accountsFixture, chains = chainsFixture } = {},
) {
  client.setQueryData(walletQueries.accounts().queryKey, accounts)
  client.setQueryData(walletQueries.chains().queryKey, chains)
}

/** The account's holdings on the selected networks. */
export function seedHoldings(client: QueryClient, holdings: AccountHoldings = holdingsFixture) {
  client.setQueryData(walletQueries.holdings(selectionFixture).queryKey, holdings)
}
