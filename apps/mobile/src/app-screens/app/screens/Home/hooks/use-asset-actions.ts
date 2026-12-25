import type { Holding, HoldingAction } from '@repo/wallet-core'
import type { Href } from 'expo-router'
import {
  ArrowDownLeftIcon,
  ArrowDownToLineIcon,
  ArrowUpFromLineIcon,
  ArrowUpRightIcon,
  type LucideIcon,
} from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

/** What a holding's action looks like and where it leads. */
export type AssetAction = {
  id: HoldingAction
  icon: LucideIcon
  label: string
  href: Href
  /** Shown under the asset's card; the rest are the moves between the wallet and the node. */
  isPrimary: boolean
}

/**
 * The one action registry: an action's icon, label and destination for a
 * holding. Every destination takes the asset as `assetId`, preselected and
 * still editable; Lightning's work on the asset's network (`chainId`). Returns
 * a holding's actions in the core's order.
 */
export function useAssetActions() {
  const { t } = useTranslation()

  const describe = (id: HoldingAction, { assetId, chainId }: Holding): AssetAction => {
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
        href: {
          pathname: '/lightning/[chainId]/move',
          params: { chainId, assetId, direction: 'in' },
        },
        isPrimary: false,
      },
      withdraw: {
        icon: ArrowUpFromLineIcon,
        label: t('Move to wallet'),
        href: {
          pathname: '/lightning/[chainId]/move',
          params: { chainId, assetId, direction: 'out' },
        },
        isPrimary: false,
      },
    } satisfies Record<HoldingAction, Omit<AssetAction, 'id'>>

    return { id, ...actions[id] }
  }

  return (holding: Holding): AssetAction[] => holding.actions.map(id => describe(id, holding))
}
