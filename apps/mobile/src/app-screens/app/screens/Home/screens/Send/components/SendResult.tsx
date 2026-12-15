import { liquidExplorerTxUrl, type PortfolioAsset, type TransferQuote } from '@repo/wallet-core'
import { router } from 'expo-router'
import { Button, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import {
  SheetCopyCard,
  SheetDetailRow,
  SheetExplorerButton,
} from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { useFormatUnits } from '@/helpers/use-format-units'
import { UiText } from '@/ui/UiText'

import { BalanceChanges } from './BalanceChanges'

/** A broadcast transfer, at the quote it was sent with. */
export type SentTransfer = { asset: PortfolioAsset; quote: TransferQuote; txid: string }

type Props = {
  sent: SentTransfer
  /** The asset the fee was paid in. */
  nativeAsset: PortfolioAsset
}

/** The receipt of a sent transfer, until the activity shows it. */
export function SendResult({ sent: { asset, quote, txid }, nativeAsset }: Props) {
  const { t } = useTranslation()
  const { chain } = useHome()
  const formatUnits = useFormatUnits()
  const explorerUrl = liquidExplorerTxUrl(chain, txid)

  return (
    <PageFrame footer={<Button onPress={() => router.dismissTo('/')}>{t('Done')}</Button>}>
      <View className='gap-1'>
        <UiText variant='headline-small'>{t('Transaction sent')}</UiText>
        <UiText variant='body-medium' className='text-muted'>
          {t('Sent to {{network}}. Waiting for the confirmation.', { network: chain.name })}
        </UiText>
      </View>

      <BalanceChanges
        asset={asset}
        feeAsset={nativeAsset}
        amountSats={quote.amount}
        feeSats={quote.feeSats}
        showsPurpose={false}
      />

      <ListGroup>
        <SheetDetailRow
          label={t('Network fee')}
          value={t('{{fee}} sats', { fee: formatUnits(quote.feeSats, 0) })}
        />
      </ListGroup>

      <SheetCopyCard
        label={t('Transaction ID')}
        value={txid}
        copiedMessage={t('Transaction ID copied')}
      />
      {explorerUrl && <SheetExplorerButton label={t('View on explorer')} url={explorerUrl} />}
    </PageFrame>
  )
}
