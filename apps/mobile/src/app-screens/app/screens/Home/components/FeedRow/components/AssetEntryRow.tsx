import type { ActivityEntry, AssetId, LightningNodeActivity, WalletScope } from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import { ArrowDownLeftIcon, ArrowUpRightIcon, ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { ActivityRow } from '@/app-screens/app/screens/Home/components/ActivityRow'
import { useActivityAmounts } from '@/app-screens/app/screens/Home/hooks/use-activity-amounts'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'
import { useLightningAssets } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { useSignedMsat } from '@/app-screens/app/screens/Home/hooks/use-signed-msat'
import { shortId } from '@/helpers/formatters'

type Props = {
  entry: ActivityEntry
  /** The node's side when the transaction moved money between the wallet and the node. */
  node: LightningNodeActivity | null
  scope: WalletScope
  /** The asset the list is about. */
  assetId: AssetId
  onPress: () => void
}

/**
 * A transaction seen from one asset: whether it sent or received that asset, and
 * when. A move between the wallet and the node reads as a top-up or a withdrawal,
 * with what the node got or gave.
 */
export function AssetEntryRow({ entry, node, scope, assetId, onPress }: Props) {
  const { t } = useTranslation()
  const amounts = useActivityAmounts(scope)
  const dates = useActivityDates()
  const { assetOf } = useLightningAssets(scope, node !== null)
  const signed = useSignedMsat()

  const amount = entry.changes.find(change => change.assetId === assetId)?.amount ?? '0'
  const isSent = amount.startsWith('-')
  // The first six and last four characters, as the extension shortens a txid.
  const txid = shortId(entry.txid, 6, 4)
  const nodeLine = node?.assetId === assetId ? node : undefined

  const title = (() => {
    if (node) return isSent ? t('Top up Lightning') : t('Withdraw from Lightning')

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

    return isSent ? t('To: {{txid}}', { txid }) : t('From: {{txid}}', { txid })
  })()

  return (
    <ActivityRow
      icon={(() => {
        if (node) return ZapIcon

        return isSent ? ArrowUpRightIcon : ArrowDownLeftIcon
      })()}
      title={title}
      badge={
        entry.timestamp === null && (
          <Chip size='sm' color='warning'>
            {t('Pending')}
          </Chip>
        )
      }
      description={description}
      amount={amounts.formatAmount(amount, assetId, true)}
      amountCaption={entry.timestamp === null ? undefined : dates.time(entry.timestamp * 1000)}
      onPress={onPress}
    />
  )
}
