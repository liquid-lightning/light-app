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
  selected: { liquid: liquidTestnetFixture.id, bitcoin: bitcoinSignetFixture.id },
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
  actions: ['send', 'receive', 'topUp', 'withdraw', 'openChannel'],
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

const readySource = { state: 'ready', syncedAt: FIXTURE_NOW, isRefreshing: false } as const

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
