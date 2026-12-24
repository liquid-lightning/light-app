import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { NodeAssetsFailed, NodeAssetsLoader } from '@/app-screens/app/components/NodeAssetsLoader'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

/** A page of the node's own parameters, which it takes for its native asset only. */
export function NativeAssetLoader({
  children,
}: {
  children: (native: LightningDisplayAsset) => ReactNode
}) {
  const { t } = useTranslation()

  return (
    <NodeAssetsLoader>
      {({ assets, isError, refetch }) => {
        if (assets === undefined && isError) return <NodeAssetsFailed onRetry={refetch} />

        if (assets === undefined) {
          return (
            <UiPage scrollEnabled={false}>
              <UiSkeleton label={t('Loading the node wallet')}>
                <UiSkeleton.Field />
                <UiSkeleton.Field />
                <UiSkeleton.Field />
                <UiSkeleton.Button />
              </UiSkeleton>
            </UiPage>
          )
        }

        const native = assets.find(asset => asset.isNative)

        // A node always lists its native asset.
        return native && children(native)
      }}
    </NodeAssetsLoader>
  )
}
