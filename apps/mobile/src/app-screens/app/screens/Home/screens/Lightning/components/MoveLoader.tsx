import type { AssetId, Msat } from '@repo/wallet-core'
import { SkeletonGroup } from 'heroui-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import {
  type LightningDisplayAsset,
  useLightningAssets,
} from '@/common/lightning/use-lightning-assets'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { useWalletAmounts } from '../hooks/use-wallet-amounts'

type Loaded = {
  /** The chain's coin, which pays every network fee. */
  native: LightningDisplayAsset
  /** Native first. */
  assets: LightningDisplayAsset[]
  /** What the wallet holds of each asset; none of an asset it does not list. */
  inWallet: Record<AssetId, Msat | undefined>
}

/** Reads what every move needs to know: the assets Lightning moves and what the wallet holds. */
export function MoveLoader({ children }: { children: (loaded: Loaded) => ReactNode }) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const { all, native, providerAssets } = useLightningAssets(scope)
  const wallet = useWalletAmounts(scope)

  if (native && providerAssets.data && wallet.amounts) {
    return children({ assets: all, inWallet: wallet.amounts, native })
  }

  return (
    <UiPage isKeyboardAware className='gap-4'>
      {(() => {
        if (wallet.isError || (!providerAssets.data && providerAssets.isError)) {
          return (
            <UiEmptyError
              title={t("Couldn't load your balances.")}
              description={t('Try again in a moment.')}
              onRetry={() => void Promise.all([wallet.refetch(), providerAssets.refetch()])}
            />
          )
        }

        return (
          <UiSkeleton label={t('Loading')} className='gap-4'>
            <UiSkeleton.Line className='w-24' />
            <SkeletonGroup.Item className='h-12 w-40 rounded-xl' />
            <UiSkeleton.Line className='w-2/3' isSmall />
            <UiSkeleton.Button size='lg' />
          </UiSkeleton>
        )
      })()}
    </UiPage>
  )
}
