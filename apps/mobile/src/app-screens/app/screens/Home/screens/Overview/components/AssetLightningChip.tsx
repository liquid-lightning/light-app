import type { AssetId, LightningScope, LightningStatus } from '@repo/wallet-core'
import { Chip, SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { ChannelStateChip } from '@/app-screens/app/components/ChannelStateChip'
import { LightningStatusChip } from '@/app-screens/app/components/LightningStatusChip'
import { useAssetChannels } from '@/app-screens/app/screens/Home/screens/Overview/hooks/use-asset-channels'
import { UiSkeleton } from '@/ui/UiSkeleton'

type Props = {
  /** The account and network whose node holds the asset. */
  scope: LightningScope
  assetId: AssetId
}

// The node's active read failed: it is offline, as a failed node is.
const UNREACHABLE: LightningStatus = { state: 'failed', code: 'unreachable' }

/**
 * The asset's Lightning in one chip: the node's state while it does not run (connecting, coming
 * up, offline), then the asset's channel (none, or its furthest along: active, opening, closing).
 * The caller places it.
 */
export function AssetLightningChip({ scope, assetId }: Props) {
  const { t } = useTranslation()
  const { node, isRunning, channels } = useAssetChannels(scope, assetId)

  if (!node.status) return <LightningStatusChip status={UNREACHABLE} />
  if (!isRunning) return <LightningStatusChip status={node.status} />

  // The channels' state shows in the asset's sheet once they read.
  if (channels.data === undefined && channels.isError) return null
  if (channels.data === undefined) {
    return (
      <UiSkeleton label={t('Loading')}>
        <SkeletonGroup.Item className='h-5 w-16 rounded-full' />
      </UiSkeleton>
    )
  }

  const [channel] = channels.data

  if (!channel) {
    return (
      <Chip size='sm' variant='soft' color='default'>
        {t('No channel')}
      </Chip>
    )
  }

  return <ChannelStateChip channel={channel} />
}
