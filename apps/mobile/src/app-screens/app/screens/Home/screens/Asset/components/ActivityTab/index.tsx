import { useQueries } from '@tanstack/react-query'
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

import { walletQueries } from '@/api/modules/wallet'
import { TokenActivity } from '@/app-screens/app/screens/Home/components/TokenActivity'
import { heldPlacesOf, type Token } from '@/app-screens/app/screens/Home/tokens'

import { ActivityList } from './components/ActivityList'
import { HeldRow } from './components/HeldRow'

type Props = {
  token: Token
  /** The page above the rows (the asset, its total and the tabs), scrolling with them. */
  header: ReactElement
}

/**
 * The token's activity on all its networks as the page itself: the list scrolls under the page's
 * head, the transactions dapps signed and did not send leading what waits.
 */
export function ActivityTab({ token, header }: Props) {
  const { t } = useTranslation()
  const places = heldPlacesOf(token)
  const held = useQueries({
    queries: places.map(({ scopedChain }) => walletQueries.heldTransactions(scopedChain.scope)),
  })

  const shownHeld = places.flatMap(({ assetId, scopedChain: { scope } }, index) =>
    (held[index]?.data ?? []).flatMap(transaction =>
      transaction.holding.some(holding => holding.assetId === assetId)
        ? [{ scope, transaction }]
        : [],
    ),
  )

  return (
    <TokenActivity token={token}>
      {feed => (
        <ActivityList
          feed={feed}
          header={header}
          emptyDescription={t('Transactions with this asset show here.')}
          onRefresh={() => Promise.all(held.map(({ refetch }) => refetch()))}
          leadingPending={shownHeld.map(({ scope, transaction }) => ({
            key: `held-${transaction.txid}`,
            element: <HeldRow held={transaction} scope={scope} />,
          }))}
        />
      )}
    </TokenActivity>
  )
}
