import type { PortfolioAsset, TransferQuote } from '@repo/wallet-core'
import { router } from 'expo-router'
import { Button, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { explorerTxUrl } from '@/common/chain-families'
import { CopyCard } from '@/common/CopyCard'
import { DetailRow } from '@/common/DetailRow'
import { ExplorerButton } from '@/common/ExplorerButton'
import { useFormatUnits } from '@/common/use-format-units'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

import { BalanceChanges } from './BalanceChanges'

/** A broadcast transfer, at the quote it was sent with. */
export type SentTransfer = {
  asset: PortfolioAsset
  /** The asset the fee was paid in. */
  feeAsset: PortfolioAsset
  /** The network it was sent on, with the account. */
  scopedChain: ScopedChain
  quote: TransferQuote
  txid: string
}

type Props = { sent: SentTransfer }

/** The receipt of a sent transfer, until the activity shows it. */
export function SendResult({ sent: { asset, feeAsset, scopedChain, quote, txid } }: Props) {
  const { t } = useTranslation()
  const { chain } = scopedChain
  const formatUnits = useFormatUnits()
  const explorerUrl = explorerTxUrl(chain, txid)

  return (
    <UiPage
      isKeyboardAware
      footer={<Button onPress={() => router.dismissTo('/')}>{t('Done')}</Button>}
    >
      <View className='gap-1'>
        <UiText variant='headline-small'>{t('Transaction sent')}</UiText>
        <UiText variant='body-medium' className='text-muted'>
          {t('Sent to {{network}}. Waiting for the confirmation.', { network: chain.name })}
        </UiText>
      </View>

      <BalanceChanges
        asset={asset}
        feeAsset={feeAsset}
        amount={quote.amount}
        fee={quote.fee}
        showsPurpose={false}
      />

      <ListGroup>
        <DetailRow
          label={t('Network fee')}
          value={t('{{fee}} sats', { fee: formatUnits(quote.fee, 0) })}
        />
      </ListGroup>

      <CopyCard
        label={t('Transaction ID')}
        value={txid}
        copiedMessage={t('Transaction ID copied')}
      />
      {explorerUrl && <ExplorerButton label={t('View on explorer')} url={explorerUrl} />}
    </UiPage>
  )
}
