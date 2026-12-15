import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import {
  type LightningDisplayAsset,
  useLightningAssets,
} from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import {
  RegionFailed,
  RegionLoading,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/RegionStates'

type Props = {
  /** The page in skeleton parts, shown while the assets load. */
  skeleton: ReactNode
  /** Native first. */
  children: (assets: LightningDisplayAsset[]) => ReactNode
}

/** Reads the node's assets for a page about one of them; their loading and failure fill the page. */
export function NodeAssetsLoader({ skeleton, children }: Props) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const assets = useLightningAssets(scope)
  const { providerAssets } = assets

  if (providerAssets.data && assets.native) return children(assets.all)

  return (
    <PageFrame>
      {(() => {
        if (providerAssets.isError) {
          return (
            <RegionFailed
              title={t("Couldn't load the node's assets")}
              description={t('Something went wrong while reading the node. Try again.')}
              onRetry={() => void providerAssets.refetch()}
            />
          )
        }

        return <RegionLoading label={t('Loading the node wallet')}>{skeleton}</RegionLoading>
      })()}
    </PageFrame>
  )
}
