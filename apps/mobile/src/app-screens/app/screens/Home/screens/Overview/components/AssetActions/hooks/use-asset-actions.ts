import type { Href } from 'expo-router'
import {
  ArrowDownLeftIcon,
  ArrowDownToLineIcon,
  ArrowUpFromLineIcon,
  ArrowUpRightIcon,
  CableIcon,
  type LucideIcon,
} from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import type {
  AssetCapability,
  HomeAsset,
} from '@/app-screens/app/screens/Home/hooks/use-home-assets'

/** What an asset's action looks like and where it leads. */
export type AssetAction = {
  capability: AssetCapability
  icon: LucideIcon
  label: string
  href: Href
  /** Shown with its label first in the row; the rest are icon buttons. */
  isPrimary: boolean
}

// The row's order. Every destination takes the asset as `assetId`, preselected and still
// editable; Lightning's work on the asset's network (`chainId`).
const ORDER = [
  'send',
  'receive',
  'topUp',
  'withdraw',
  'openChannel',
] as const satisfies readonly AssetCapability[]

/**
 * The one action registry: a capability's icon, label and destination for an
 * asset. Returns an asset's actions in registry order.
 */
export function useAssetActions() {
  const { t } = useTranslation()

  const describe = (
    capability: AssetCapability,
    { assetId, symbol, scopedChain }: HomeAsset,
  ): AssetAction => {
    const chainId = scopedChain.chain.id
    const actions = {
      send: {
        icon: ArrowUpRightIcon,
        label: t('Send'),
        href: { pathname: '/send', params: { assetId } },
        isPrimary: true,
      },
      receive: {
        icon: ArrowDownLeftIcon,
        label: t('Receive'),
        href: { pathname: '/receive', params: { assetId } },
        isPrimary: true,
      },
      topUp: {
        icon: ArrowDownToLineIcon,
        label: t('Top up'),
        href: { pathname: '/lightning/[chainId]/top-up', params: { chainId, assetId } },
        isPrimary: false,
      },
      withdraw: {
        icon: ArrowUpFromLineIcon,
        label: t('Withdraw'),
        href: { pathname: '/lightning/[chainId]/withdraw', params: { chainId, assetId } },
        isPrimary: false,
      },
      openChannel: {
        icon: CableIcon,
        label: t('Open {{symbol}} channel', { symbol }),
        href: { pathname: '/lightning/[chainId]/open-channel', params: { chainId, assetId } },
        isPrimary: false,
      },
    } satisfies Record<AssetCapability, Omit<AssetAction, 'capability'>>

    return { capability, ...actions[capability] }
  }

  return (asset: HomeAsset): AssetAction[] =>
    ORDER.filter(capability => asset.capabilities.includes(capability)).map(capability =>
      describe(capability, asset),
    )
}
