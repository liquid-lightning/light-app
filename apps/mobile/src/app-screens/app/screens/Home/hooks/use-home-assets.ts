import {
  type LightningCustody,
  MSAT_PER_BASE_UNIT,
  type Msat,
  type PortfolioAsset,
} from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import { walletQueries, type WalletScope } from '@/api/modules/wallet'
import { isLiveChannel } from '@/app-screens/app/screens/Home/lightning/channels'
import {
  type LightningAssetBalance,
  useLightningBalances,
} from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-balances'
import { useLightning } from '@/common/Lightning/use-lightning'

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
  rawAssetId: string
  symbol: string
  name: string
  isNative: boolean
  /** What `total` reads in. */
  decimals: number
  /** The wallet's entry, with the registry's word on the asset; null when only Lightning holds it. */
  onChain: PortfolioAsset | null
  /** Null unless the account enabled Lightning and its node may move the asset. */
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
 * The account's assets on the selected network, the one place the wallet and
 * Lightning meet (plan §7.0.1): the wallet's assets in its order, then those
 * only the node holds. The wallet's part shows as soon as it syncs; the
 * Lightning part, only once the account enabled Lightning, fills in when the
 * node answers. Each asset carries what can be done with it.
 */
export function useHomeAssets(scope: WalletScope) {
  const portfolio = useQuery(walletQueries.portfolio(scope))
  const lightning = useLightning(scope)
  // Showing Lightning connects the node, as light-app does in the foreground.
  const node = useQuery({
    ...lightningQueries.status(scope, 'active'),
    enabled: lightning.isEnabled,
  })
  const status = lightning.isEnabled ? node.data : undefined
  const isRunning = status?.state === 'on'
  const balances = useLightningBalances(scope, isRunning)
  const channels = useQuery({ ...lightningQueries.channels(scope), enabled: isRunning })

  const lightningOf = (rawAssetId: string): AssetLightningPart | null => {
    if (!lightning.isEnabled) return null
    if (status?.state === 'failed' || (!status && node.isError)) return { state: 'error' }
    if (status?.state !== 'on') return { state: 'loading' }
    if (!balances.rows) return balances.isError ? { state: 'error' } : { state: 'loading' }

    const balance = balances.rows.find(row => row.rawAssetId === rawAssetId)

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
    onChain: PortfolioAsset | null,
    part: AssetLightningPart | null,
  ): AssetCapability[] => {
    if (part?.state !== 'ready') return ALWAYS

    const { balance } = part
    const holdsOnNode = BigInt(balance.onNode) > 0n
    const hasChannel = channels.data?.open.some(
      channel => channel.rawAssetId === balance.rawAssetId && isLiveChannel(channel),
    )
    // light-app's "Open SYM channel": the node holds the asset but has no channel in it (`MainTab.kt:400-401`).
    const opensChannel = hasChannel === false && holdsOnNode

    return [
      ...ALWAYS,
      ...(BigInt(onChain?.amountSats ?? '0') > 0n ? (['topUp'] as const) : []),
      ...(holdsOnNode ? (['withdraw'] as const) : []),
      ...(opensChannel ? (['openChannel'] as const) : []),
    ]
  }

  const totalOf = (onChain: PortfolioAsset | null, part: AssetLightningPart | null) => {
    const onNode = part?.state === 'ready' ? BigInt(part.totalMsat) / MSAT_PER_BASE_UNIT : 0n

    return (BigInt(onChain?.amountSats ?? '0') + onNode).toString()
  }

  const walletAssets = portfolio.data?.data?.assets

  const assets = walletAssets && [
    ...walletAssets.map((asset): HomeAsset => {
      const part = lightningOf(asset.rawAssetId)

      return {
        rawAssetId: asset.rawAssetId,
        symbol: asset.symbol,
        name: asset.name,
        isNative: asset.isNative,
        decimals: asset.decimals,
        onChain: asset,
        lightning: part,
        total: totalOf(asset, part),
        capabilities: capabilitiesOf(asset, part),
      }
    }),
    // Assets only the node holds show once it holds any, as light-app's Lightning card.
    ...(balances.rows ?? [])
      .filter(
        row =>
          !walletAssets.some(asset => asset.rawAssetId === row.rawAssetId) &&
          lightningMsat(row) > 0n,
      )
      .map((row): HomeAsset => {
        const part = lightningOf(row.rawAssetId)

        return {
          rawAssetId: row.rawAssetId,
          symbol: row.asset.symbol,
          name: row.asset.name,
          isNative: row.asset.isNative,
          decimals: row.asset.precision,
          onChain: null,
          lightning: part,
          total: totalOf(null, part),
          capabilities: capabilitiesOf(null, part),
        }
      }),
  ]

  return {
    /** Undefined until the wallet's first sync produced data; the native asset first. */
    assets,
    /** The wallet's sync, which the assets wait for. */
    portfolio,
    isLightningEnabled: lightning.isEnabled,
  }
}
