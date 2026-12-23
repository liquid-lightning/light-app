import type { AssetId } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

import { type ScopedChain, walletQueries } from '@/api/modules/wallet'

import { ActivityList } from './components/ActivityList'
import { HeldRow } from './components/HeldRow'

type Props = {
  /** The network the asset is on, with the account. */
  scopedChain: ScopedChain
  assetId: AssetId
  /** The page above the rows (the asset, its total and the tabs), scrolling with them. */
  header: ReactElement
}

/**
 * The asset's activity as the page itself: the list scrolls under the page's head, the
 * transactions dapps signed and did not send leading what waits.
 */
export function ActivityTab({ scopedChain, assetId, header }: Props) {
  const { t } = useTranslation()
  const { scope } = scopedChain
  const held = useQuery(walletQueries.heldTransactions(scope))

  const shownHeld = (held.data ?? []).filter(transaction =>
    transaction.holding.some(holding => holding.assetId === assetId),
  )

  return (
    <ActivityList
      scopedChain={scopedChain}
      assetId={assetId}
      header={header}
      emptyDescription={t('Transactions with this asset show here.')}
      onRefresh={held.refetch}
      leadingPending={shownHeld.map(transaction => ({
        key: `held-${transaction.txid}`,
        element: <HeldRow held={transaction} scope={scope} />,
      }))}
    />
  )
}
