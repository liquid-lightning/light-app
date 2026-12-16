import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import {
  type LightningDisplayAsset,
  useLightningAssets,
} from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { useLightningRouteChain } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'

type LoadedAssets = {
  /** Native first; undefined until the node's assets and its native asset are read. */
  assets: LightningDisplayAsset[] | undefined
  isError: boolean
  refetch: () => void
}

type Props = {
  children: (result: LoadedAssets) => ReactNode
}

/** Reads the node's assets for a page about one of them; the page decides what each state shows. */
export function NodeAssetsLoader({ children }: Props) {
  const { scope } = useLightningRouteChain()
  const assets = useLightningAssets(scope)
  const { providerAssets } = assets
  const isRead = providerAssets.data !== undefined && assets.native !== undefined

  return children({
    assets: isRead ? assets.all : undefined,
    isError: providerAssets.isError,
    refetch: () => void providerAssets.refetch(),
  })
}

/** A node page whose assets could not be read, with a retry. */
export function NodeAssetsFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation()

  return (
    <UiPage>
      <UiEmptyError
        title={t("Couldn't load the node's assets")}
        description={t('Something went wrong while reading the node. Try again.')}
        onRetry={onRetry}
      />
    </UiPage>
  )
}
