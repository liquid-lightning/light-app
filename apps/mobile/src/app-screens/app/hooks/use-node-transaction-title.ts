import type { LightningNodeHistoryEntry } from '@repo/wallet-core'
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  type LucideIcon,
  RefreshCwIcon,
} from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

/** Which way a transaction of the node went: in, out, or between its own wallets. */
export function nodeTransactionIconOf({
  lines: [main],
}: Pick<LightningNodeHistoryEntry, 'lines'>): LucideIcon {
  if (main?.transfer) return RefreshCwIcon

  return main?.amount.startsWith('-') ? ArrowUpRightIcon : ArrowDownLeftIcon
}

/** What a transaction of the node did, seen from one of its amounts. */
export function useNodeTransactionTitle() {
  const { t } = useTranslation()

  return ({
    kind,
    amount,
    symbol,
  }: Pick<LightningNodeHistoryEntry, 'kind'> & { amount: string; symbol: string }) => {
    if (kind === 'to-asset-wallet') return t('Moved to the asset wallet')
    if (kind === 'from-asset-wallet') return t('Moved from the asset wallet')
    if (kind === 'regroup') return t('Moved within your node')

    return amount.startsWith('-')
      ? t('Sent {{symbol}}', { symbol })
      : t('Received {{symbol}}', { symbol })
  }
}
