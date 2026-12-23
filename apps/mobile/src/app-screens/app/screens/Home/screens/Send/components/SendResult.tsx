import type { TransferQuote } from '@repo/wallet-core'
import { router, Stack } from 'expo-router'
import { Button } from 'heroui-native'
import { ArrowUpRightIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { TransactionHead } from '@/app-screens/app/screens/Home/components/TransactionHead'
import { explorerTxUrl } from '@/common/chain-families'
import { CopyFactRow } from '@/common/CopyFactRow'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import { ExplorerLink } from '@/common/ExplorerLink'

import type { ChainTarget } from '../chain-target'
import { useTransferAmount } from '../hooks/use-transfer-amount'

/** A broadcast transfer, at the quote it was sent with. */
export type SentTransfer = { target: ChainTarget; quote: TransferQuote; txid: string }

/** The receipt of a sent transfer: its transaction's page as it will show in the activity. */
export function SendResult({ sent: { target, quote, txid } }: { sent: SentTransfer }) {
  const { t } = useTranslation()
  const amounts = useTransferAmount()
  const { asset, feeAsset } = target
  const { chain } = target.scopedChain
  const amount = amounts.parts(asset, quote.amount)
  const explorerUrl = explorerTxUrl(chain, txid)

  return (
    <ActionPage
      actions={
        <Button size='lg' variant='tertiary' onPress={() => router.dismissTo('/')}>
          {t('Done')}
        </Button>
      }
    >
      <Stack.Screen options={{ title: '', gestureEnabled: true, headerBackVisible: false }} />

      <TransactionHead
        txid={txid}
        icon={ArrowUpRightIcon}
        title={t('Sent')}
        amount={{ ...amount, value: `−${amount.value}` }}
        status={{ label: t('Pending'), color: 'warning' }}
        date={t('Waiting for the confirmation')}
      />

      <DetailList>
        <DetailRow label={t('Network')} value={chain.name} />
        <DetailRow label={t('Fee')} value={amounts.text(feeAsset, quote.fee)} />
        <CopyFactRow
          label={t('Transaction ID')}
          value={txid}
          copiedMessage={t('Transaction ID copied')}
        />
      </DetailList>

      {explorerUrl && <ExplorerLink url={explorerUrl} />}
    </ActionPage>
  )
}
