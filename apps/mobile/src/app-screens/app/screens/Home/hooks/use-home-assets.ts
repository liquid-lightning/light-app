import {
  type AssetId,
  type LightningCustody,
  MSAT_PER_BASE_UNIT,
  type Msat,
  type PortfolioAsset,
} from '@repo/wallet-core'
import { useQueries } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import { type ScopedChain, useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { useLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import { isLiveChannel } from '@/app-screens/app/screens/Home/channels'
import { lightningDisplayAssets } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import {
  type LightningAssetBalance,
  lightningBalanceRows,
} from '@/app-screens/app/screens/Home/hooks/use-lightning-balances'

/** What the account can do with an asset; each has one action in the registry. */
export type AssetCapability = 'send' | 'receive' | 'topUp' | 'withdraw' | 'openChannel'

/** The asset on the account's Lightning node: read while the node answers, then its amounts. */
export type AssetLightningPart =
  | { state: 'loading' }
  | { state: 'error' }
  | {
      state: 'ready'
      balance: LightningAssetBalance
      /** Everything the node holds of the asset: in channels, moving, and on-chain on the node. */
      totalMsat: Msat
      custody: LightningCustody
    }

/** One asset of the account, wherever its money is. */
export type HomeAsset = {
  assetId: AssetId
  /** The network the asset is on, with the account. */
  scopedChain: ScopedChain
  symbol: string
  name: string
  isNative: boolean
  /** What `total` reads in. */
  decimals: number
  /** The wallet's entry, with its family's word on the asset; null when only Lightning holds it. */
  onChain: PortfolioAsset | null
  /** Null unless the account enabled Lightning on the asset's network and its node there may move it. */
  lightning: AssetLightningPart | null
  /** Base units: on-chain, plus what the node holds once it is read. */
  total: string
  capabilities: AssetCapability[]
}

// Send and Receive serve both rails, so every asset has them.
const ALWAYS: AssetCapability[] = ['send', 'receive']

/** Everything the node holds of an asset: in channels, moving, and on-chain on the node. */
function lightningMsat(balance: LightningAssetBalance) {
  return BigInt(balance.inChannels) + BigInt(balance.moving) + BigInt(balance.onNode)
}

/**
 * The selected account's assets on every family's selected network, the one
 * place the wallet and Lightning meet (plan §7.0.1): each family's assets in
 * the wallet's order, families in `CHAIN_FAMILIES` order, then those only a
 * node holds. A family's part shows as soon as its network syncs; an asset's
 * Lightning part, only once the account enabled Lightning on the asset's
 * network, fills in when that network's node answers. Each asset carries what
 * can be done with it.
 */
export function useHomeAssets() {
  const { selected } = useWalletSelection()
  const portfolios = useQueries({
    queries: selected.map(({ scope }) => walletQueries.portfolio(scope)),
  })
  const lightningChains = useLightningChains()
  // Showing Lightning connects each enabled network's node, as light-app does in the foreground.
  const nodes = useQueries({
    queries: lightningChains.map(({ scopedChain, isEnabled }) => ({
      ...lightningQueries.status(scopedChain.scope, 'active'),
      enabled: isEnabled,
    })),
  })
  const isRunning = lightningChains.map(
    ({ isEnabled }, index) => isEnabled && nodes[index]?.data?.state === 'on',
  )
  const providerAssets = useQueries({
    queries: lightningChains.map(({ scopedChain }, index) => ({
      ...lightningQueries.assets(scopedChain.scope),
      enabled: isRunning[index],
    })),
  })
  const balances = useQueries({
    queries: lightningChains.map(({ scopedChain }, index) => ({
      ...lightningQueries.balances(scopedChain.scope),
      enabled: isRunning[index],
    })),
  })
  const channels = useQueries({
    queries: lightningChains.map(({ scopedChain }, index) => ({
      ...lightningQueries.channels(scopedChain.scope),
      enabled: isRunning[index],
    })),
  })

  /** Each network's Lightning as Home shows it: the node's state, and its amounts per asset. */
  const lightning = lightningChains.map(({ scopedChain, isEnabled }, index) => {
    const node = nodes[index]
    const assetList = providerAssets[index]
    const balanceList = balances[index]
    const portfolio =
      portfolios[selected.findIndex(({ chain }) => chain.id === scopedChain.chain.id)]
    const walletNative = portfolio?.data?.data?.assets.find(asset => asset.isNative)
    const assets = lightningDisplayAssets(scopedChain.chain, walletNative, assetList?.data)

    return {
      scopedChain,
      isEnabled,
      status: isEnabled ? node?.data : undefined,
      isNodeError: node?.isError === true,
      rows: lightningBalanceRows(assets, balanceList?.data),
      // The first read failed: of the balances, or of the node's assets naming them.
      isBalancesError:
        (!balanceList?.data && balanceList?.isError === true) ||
        (!assets.native && !assetList?.data && assetList?.isError === true),
      channels: channels[index]?.data,
    }
  })
  const lightningOfChain = (scopedChain: ScopedChain) =>
    lightning.find(candidate => candidate.scopedChain.chain.id === scopedChain.chain.id)

  const lightningOf = (scopedChain: ScopedChain, assetId: AssetId): AssetLightningPart | null => {
    const chainLightning = lightningOfChain(scopedChain)

    if (!chainLightning?.isEnabled) return null

    const { status, rows } = chainLightning

    if (status?.state === 'failed' || (!status && chainLightning.isNodeError)) {
      return { state: 'error' }
    }
    if (status?.state !== 'on') return { state: 'loading' }
    if (!rows) return chainLightning.isBalancesError ? { state: 'error' } : { state: 'loading' }

    const balance = rows.find(row => row.assetId === assetId)

    if (!balance) return null

    return {
      state: 'ready',
      balance,
      totalMsat: lightningMsat(balance).toString(),
      custody: status.custody,
    }
  }

  // Each move needs something to move: a top-up the wallet's funds, a withdrawal the node's on-chain funds.
  const capabilitiesOf = (
    scopedChain: ScopedChain,
    onChain: PortfolioAsset | null,
    part: AssetLightningPart | null,
  ): AssetCapability[] => {
    if (part?.state !== 'ready') return ALWAYS

    const { balance } = part
    const holdsOnNode = BigInt(balance.onNode) > 0n
    const hasChannel = lightningOfChain(scopedChain)?.channels?.open.some(
      channel => channel.assetId === balance.assetId && isLiveChannel(channel),
    )
    // light-app's "Open SYM channel": the node holds the asset but has no channel in it (`MainTab.kt:400-401`).
    const opensChannel = hasChannel === false && holdsOnNode

    return [
      ...ALWAYS,
      ...(BigInt(onChain?.amount ?? '0') > 0n ? (['topUp'] as const) : []),
      ...(holdsOnNode ? (['withdraw'] as const) : []),
      ...(opensChannel ? (['openChannel'] as const) : []),
    ]
  }

  const totalOf = (onChain: PortfolioAsset | null, part: AssetLightningPart | null) => {
    const onNode = part?.state === 'ready' ? BigInt(part.totalMsat) / MSAT_PER_BASE_UNIT : 0n

    return (BigInt(onChain?.amount ?? '0') + onNode).toString()
  }

  const synced = selected.flatMap((scopedChain, index) => {
    const walletAssets = portfolios[index]?.data?.data?.assets

    return walletAssets ? [{ scopedChain, walletAssets }] : []
  })
  const walletAssetIds = new Set(
    synced.flatMap(({ walletAssets }) => walletAssets.map(asset => asset.assetId)),
  )

  const assets: HomeAsset[] | undefined =
    synced.length === 0
      ? undefined
      : [
          ...synced.flatMap(({ scopedChain, walletAssets }) =>
            walletAssets.map((asset): HomeAsset => {
              const part = lightningOf(scopedChain, asset.assetId)

              return {
                assetId: asset.assetId,
                scopedChain,
                symbol: asset.symbol,
                name: asset.name,
                isNative: asset.isNative,
                decimals: asset.decimals,
                onChain: asset,
                lightning: part,
                total: totalOf(asset, part),
                capabilities: capabilitiesOf(scopedChain, asset, part),
              }
            }),
          ),
          // Assets only a node holds show once it holds any, as light-app's Lightning card.
          ...lightning.flatMap(({ scopedChain, rows }) =>
            (rows ?? []).flatMap((row): HomeAsset[] => {
              if (walletAssetIds.has(row.assetId) || lightningMsat(row) === 0n) return []

              const part = lightningOf(scopedChain, row.assetId)

              return [
                {
                  assetId: row.assetId,
                  scopedChain,
                  symbol: row.asset.symbol,
                  name: row.asset.name,
                  isNative: row.asset.isNative,
                  decimals: row.asset.precision,
                  onChain: null,
                  lightning: part,
                  total: totalOf(null, part),
                  capabilities: capabilitiesOf(scopedChain, null, part),
                },
              ]
            }),
          ),
        ]

  return {
    /** Undefined until a network's first sync produced data; each family's native asset first. */
    assets,
    /**
     * Each family's network's sync, in `CHAIN_FAMILIES` order, which the assets wait for; the
     * first without data stands for them until one has.
     */
    portfolios,
    /** The networks the account enabled Lightning on, in `CHAIN_FAMILIES` order. */
    lightningChains: lightning.flatMap(({ scopedChain, isEnabled }) =>
      isEnabled ? [scopedChain] : [],
    ),
  }
}
