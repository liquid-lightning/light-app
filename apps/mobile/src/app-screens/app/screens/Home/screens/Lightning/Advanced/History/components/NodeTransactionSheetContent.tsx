import { liquidExplorerTxUrl, type LightningNodeTransaction } from '@repo/wallet-core'
import { BottomSheet, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import {
  SheetCopyCard,
  SheetDetailRow,
  SheetExplorerButton,
} from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { useLightningAssets } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'
import { shortId } from '@/helpers/formatters'
import { UiText } from '@/ui/UiText'

import { useSignedMsat } from '../hooks/use-signed-msat'
import type { NodeTransactionSummary, TrackedIo } from '../node-transaction-summary'

type Props = {
  transaction: LightningNodeTransaction
  summary: NodeTransactionSummary
  nativeAssetId: string
  /** The node's block height; null while unknown. */
  tip: number | null
}

/** A node transaction's details (light-app's expanded transaction card). */
export function NodeTransactionSheetContent({ transaction, summary, nativeAssetId, tip }: Props) {
  const { t } = useTranslation()
  const { chain, scope } = useHome()
  const { assetOf } = useLightningAssets(scope)
  const { format } = useMsatFormat()
  const signed = useSignedMsat()
  const nativeAsset = assetOf(nativeAssetId)
  const explorerUrl = liquidExplorerTxUrl(chain, transaction.txid)
  const assetWalletOutputs = transaction.assets?.outputs ?? []

  const confirmations = (() => {
    if (transaction.blockHeight === null) return t('Unconfirmed')
    if (tip === null || tip < transaction.blockHeight) {
      return t('Block {{height}}', { height: transaction.blockHeight })
    }

    return String(tip - transaction.blockHeight + 1)
  })()

  const ioRows = (ios: TrackedIo[]) =>
    ios.map(({ index, utxo }) => (
      <SheetDetailRow
        key={`${utxo.txid}:${utxo.vout}:${index}`}
        label={`#${index} ${utxo.address ?? shortId(utxo.txid, 8, 0)}`}
        value={format(utxo.amount, nativeAsset)}
      />
    ))

  return (
    <BottomSheet.Content>
      <BottomSheet.Header>
        <BottomSheet.Title>{t('Transaction')}</BottomSheet.Title>
      </BottomSheet.Header>
      <BottomSheet.Body className='gap-4'>
        <View className='items-center gap-1'>
          {summary.lines.map(line => (
            <UiText key={line.rawAssetId} variant='headline-small' numberOfLines={1}>
              {signed(line, assetOf(line.rawAssetId))}
            </UiText>
          ))}
        </View>

        <ListGroup>
          <SheetDetailRow label={t('Confirmations')} value={confirmations} />
          {summary.fee > 0n && (
            <SheetDetailRow
              label={t('Fee')}
              value={format(summary.fee.toString(), nativeAsset, { full: true })}
            />
          )}
        </ListGroup>

        {assetWalletOutputs.length > 0 && (
          <View className='gap-2'>
            <UiText variant='overline2' className='text-muted'>
              {t('Asset wallet')}
            </UiText>
            <ListGroup>
              {assetWalletOutputs.map((output, index) => (
                <SheetDetailRow
                  key={`${output.address}:${output.rawAssetId}:${index}`}
                  label={output.address || '—'}
                  value={signed(
                    { msat: BigInt(output.amount), transfer: false },
                    assetOf(output.rawAssetId),
                  )}
                />
              ))}
            </ListGroup>
          </View>
        )}

        <UiText variant='body-small' className='text-muted'>
          {t('Only inputs and outputs tracked by your node are shown below.')}
        </UiText>
        {summary.inputs.length > 0 && (
          <View className='gap-2'>
            <UiText variant='overline2' className='text-muted'>
              {t('Inputs')}
            </UiText>
            <ListGroup>{ioRows(summary.inputs)}</ListGroup>
          </View>
        )}
        {summary.outputs.length > 0 && (
          <View className='gap-2'>
            <UiText variant='overline2' className='text-muted'>
              {t('Outputs')}
            </UiText>
            <ListGroup>{ioRows(summary.outputs)}</ListGroup>
          </View>
        )}
        {!summary.inputs.length && !summary.outputs.length && (
          <UiText variant='body-small' className='text-muted'>
            {t('No tracked inputs or outputs in this transaction.')}
          </UiText>
        )}

        <SheetCopyCard
          label={t('Transaction ID')}
          value={transaction.txid}
          copiedMessage={t('Transaction ID copied')}
        />
        {explorerUrl && <SheetExplorerButton label={t('View on explorer')} url={explorerUrl} />}
      </BottomSheet.Body>
    </BottomSheet.Content>
  )
}
