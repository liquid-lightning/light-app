import type { ChainId, Holding } from '@repo/wallet-core'
import { ArrowDownLeftIcon, ArrowUpRightIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { ActionCapsule } from '@/app-screens/app/components/ActionCapsule'
import { useAssetActions } from '@/app-screens/app/screens/Home/hooks/use-asset-actions'

/**
 * The actions of a network not read yet, which may take a while or keep failing: nothing to send
 * is known, while its address is, so it can already receive.
 */
export function UnreadNetworkActions({ chainId }: { chainId: ChainId }) {
  const { t } = useTranslation()

  return (
    <ActionCapsule
      actions={[
        { id: 'send', icon: ArrowUpRightIcon, label: t('Send'), href: null },
        {
          id: 'receive',
          icon: ArrowDownLeftIcon,
          label: t('Receive'),
          href: { pathname: '/receive', params: { chainId } },
        },
      ]}
    />
  )
}

/** A holding's Send and Receive. Its moves to and from the node live in the node's sheet. */
export function AssetActions({ holding }: { holding: Holding }) {
  const actionsOf = useAssetActions()

  return <ActionCapsule actions={actionsOf(holding).filter(action => action.isPrimary)} />
}
