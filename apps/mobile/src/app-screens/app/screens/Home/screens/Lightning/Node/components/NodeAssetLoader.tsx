import { Redirect } from 'expo-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { NodeAssetsFailed, NodeAssetsLoader } from '@/app-screens/app/components/NodeAssetsLoader'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

type Loaded = {
  asset: LightningDisplayAsset
  /** What pays the node's fees. */
  native: LightningDisplayAsset
}

/** The asset the URL names (`assetId`), once the node lists it; back to Home when it does not. */
export function NodeAssetLoader({ children }: { children: (loaded: Loaded) => ReactNode }) {
  const assetId = useAssetIdParam()

  return (
    <NodeAssetsLoader>
      {({ assets, isError, refetch }) => {
        if (assets === undefined && isError) return <NodeAssetsFailed onRetry={refetch} />
        if (assets === undefined) return <NodeStepSkeleton />

        const asset = assets.find(candidate => candidate.assetId === assetId)
        const native = assets.find(candidate => candidate.isNative)

        if (!asset || !native) return <Redirect href='/' />

        return children({ asset, native })
      }}
    </NodeAssetsLoader>
  )
}

/** A step that asks which way the money goes, while the node is read. */
export function NodeStepSkeleton() {
  const { t } = useTranslation()

  return (
    <UiPage scrollEnabled={false}>
      <UiSkeleton label={t('Loading the node wallet')}>
        <UiSkeleton.Line className='w-1/2' />
        <UiSkeleton.List rows={2} prefix='avatar' hasDescription hasSeparators />
      </UiSkeleton>
    </UiPage>
  )
}
