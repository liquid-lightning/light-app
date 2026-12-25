import type { LightningNodeInfo } from '@repo/wallet-core'
import { SkeletonGroup } from 'heroui-native'
import { ServerIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { CopyFactRow } from '@/common/CopyFactRow'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { shortId } from '@/helpers/formatters'
import { UiDebossIcon } from '@/ui/UiDebossIcon'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

type Props = {
  node: LightningNodeInfo
  /** What the fees it collected are counted in. */
  native: LightningDisplayAsset
}

/** What the node says about itself (light-app `NodeSheet`): its name, then what it is known by. */
export function NodeFacts({ node, native }: Props) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()

  return (
    <View className='gap-4'>
      <View className='flex-row items-center gap-3'>
        <UiDebossIcon icon={ServerIcon} />
        <View className='flex-1'>
          <UiText variant='title-large' numberOfLines={1}>
            {node.alias || shortId(node.id, 8, 7)}
          </UiText>
          <UiText variant='body-medium' className='text-muted'>
            {[
              t('{{count}} active channel', { count: node.activeChannels }),
              t('{{count}} peer', { count: node.peers }),
            ].join(' · ')}
          </UiText>
        </View>
      </View>
      <DetailList>
        <CopyFactRow label={t('Node ID')} value={node.id} copiedMessage={t('Node ID copied')} />
        {/* light-app's connect string: the id at the node's first address. */}
        <CopyFactRow
          label={t('Connect string')}
          value={node.connectString}
          copiedMessage={t('Connect string copied')}
        />
        <DetailRow label={t('Block height')} value={String(node.blockHeight)} />
        <DetailRow label={t('Version')} value={node.version} />
        <DetailRow
          label={t('Fees collected')}
          value={format(node.feesCollected, native, { full: true })}
        />
      </DetailList>
    </View>
  )
}

/** The facts while the node is read. Inside `UiSkeleton`. */
export function NodeFactsSkeleton() {
  return (
    <View className='gap-4'>
      <View className='flex-row items-center gap-3'>
        <SkeletonGroup.Item className='size-10 rounded-full' />
        <View className='flex-1'>
          <UiSkeleton.Line className='w-1/2' />
          <UiSkeleton.Line className='w-1/3' isSmall />
        </View>
      </View>
      <UiSkeleton.List rows={5} hasSeparators />
    </View>
  )
}
