import type { LightningNodeHistoryEntry } from '@repo/wallet-core'
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  type LucideIcon,
  RefreshCwIcon,
} from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

/** Which way a transaction of the node's own wallets went: in, out, or between the two. */
export function nodeTransactionIconOf({
  kind,
  lines: [main],
}: Pick<LightningNodeHistoryEntry, 'kind' | 'lines'>): LucideIcon {
  if (kind === 'fee-top-up' || main?.transfer) return RefreshCwIcon

  return main?.amount.startsWith('-') ? ArrowUpRightIcon : ArrowDownLeftIcon
}

/** What a transaction of the node's own wallets did, seen from one of its amounts. */
export function useNodeTransactionTitle() {
  const { t } = useTranslation()

  return ({
    kind,
    amount,
    symbol,
  }: Pick<LightningNodeHistoryEntry, 'kind'> & { amount: string; symbol: string }) => {
    if (kind === 'fee-top-up') return t('Fee balance top-up')
    if (kind === 'regroup') return t('Moved within your node')

    return amount.startsWith('-')
      ? t('Sent {{symbol}}', { symbol })
      : t('Received {{symbol}}', { symbol })
  }
}
