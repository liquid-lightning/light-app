import type { AssetId, LightningScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import { useLightningNodeStatus } from '@/app-screens/app/hooks/use-lightning-node-status'
import { liveChannelsOf } from '@/app-screens/app/screens/Home/screens/Overview/asset-lightning'

/**
 * One asset's Lightning where Home shows it: the node's state (its active read, which wakes it,
 * as looking at the node does), and once it runs, the node's live channels in the asset.
 */
export function useAssetChannels(scope: LightningScope, assetId: AssetId) {
  const node = useLightningNodeStatus(scope)
  const isRunning = node.status?.state === 'on'
  const channels = useQuery({
    ...lightningQueries.channels(scope),
    enabled: isRunning,
    select: data => liveChannelsOf(data, assetId),
  })

  return { node, isRunning, channels }
}
