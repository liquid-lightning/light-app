import type { LightningNodeHistoryEntry } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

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
