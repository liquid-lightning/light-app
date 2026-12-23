import type { ActivityEntry, AssetId, LightningNodeActivity, WalletScope } from '@repo/wallet-core'
import { router } from 'expo-router'
import { Chip } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { useWalletSelection } from '@/api/modules/wallet'
import { useSignedMsat } from '@/app-screens/app/hooks/use-signed-msat'
import { ActivityRow } from '@/app-screens/app/screens/Home/components/ActivityRow'
import {
  entryIconOf,
  entryTransitionTag,
  isLightningMove,
} from '@/app-screens/app/screens/Home/entry-mark'
import { useActivityAmounts } from '@/app-screens/app/screens/Home/hooks/use-activity-amounts'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { useActivityDates } from '@/common/use-activity-dates'

type Props = {
  entry: ActivityEntry
  /** The node's side when the transaction moved money between the wallet and the node. */
  node: LightningNodeActivity | null
  scope: WalletScope
  /** The asset the list is about. */
  assetId: AssetId
}

/**
 * A transaction seen from one asset: whether it sent or received that asset, and
 * when. A move between the wallet and the node reads as a top-up or a withdrawal,
 * with what the node got or gave. Pressing it opens the transaction's page, its
 * mark growing into the page's head.
 */
export function AssetEntryRow({ entry, node, scope, assetId }: Props) {
  const { t } = useTranslation()
  const amounts = useActivityAmounts(scope)
  const dates = useActivityDates()
  const { assetOf } = useLightningAssets(scope, node !== null)
  const signed = useSignedMsat()

  const amount = entry.changes.find(change => change.assetId === assetId)?.amount ?? '0'
  const isSent = amount.startsWith('-')
  const network = useWalletSelection().chains.find(chain => chain.id === scope.chainId)
  const nodeLine = node?.assetId === assetId ? node : undefined

  const title = (() => {
    if (isLightningMove(entry, node)) {
      return isSent ? t('Top up Lightning') : t('Withdraw from Lightning')
    }

    return isSent ? t('Sent') : t('Received')
  })()

  const description = (() => {
    if (nodeLine) {
      return t('Lightning node {{amount}}', {
        amount: signed({ amount: nodeLine.amount, transfer: false }, assetOf(assetId), {
          hideable: false,
        }),
      })
    }

    // The wallet knows the transaction, not who is on its other side.
    return network?.name ?? ''
  })()

  return (
    <ActivityRow
      icon={entryIconOf(entry, node, assetId)}
      markTransitionTag={entryTransitionTag(entry.txid)}
      title={title}
      badge={
        entry.timestamp === null && (
          <Chip size='sm' variant='soft' color='warning'>
            {t('Pending')}
          </Chip>
        )
      }
      description={description}
      amount={amounts.formatAmount(amount, assetId, true)}
      amountCaption={entry.timestamp === null ? undefined : dates.time(entry.timestamp * 1000)}
      // The pressed row holds the mark that animates, so it pushes the page itself (no `Link`).
      onPress={() =>
        router.push({ pathname: '/transaction', params: { assetId, txid: entry.txid } })
      }
    />
  )
}
