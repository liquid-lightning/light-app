import type { LightningNodeHistoryEntry, TrackedIo } from '@repo/wallet-core'
import { BottomSheet, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { useSignedMsat } from '@/app-screens/app/hooks/use-signed-msat'
import { explorerTxUrl } from '@/common/chain-families'
import { CopyCard } from '@/common/CopyCard'
import { DetailRow } from '@/common/DetailRow'
import { ExplorerButton } from '@/common/ExplorerButton'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { shortId } from '@/helpers/formatters'
import { UiText } from '@/ui/UiText'

type Props = {
  entry: LightningNodeHistoryEntry
  nativeAssetId: string
  /** The node's block height; null while unknown. */
  tip: number | null
}

/** A node transaction's details (light-app's expanded transaction card). */
export function NodeTransactionSheetContent({ entry, nativeAssetId, tip }: Props) {
  const { t } = useTranslation()
  const { chain, scope } = useLightningRouteChain()
  const { assetOf } = useLightningAssets(scope)
  const { format } = useMsatFormat()
  const signed = useSignedMsat()
  const { transaction } = entry
  const nativeAsset = assetOf(nativeAssetId)
  const explorerUrl = explorerTxUrl(chain, transaction.txid)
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
      <DetailRow
        key={`${utxo.txid}:${utxo.vout}:${index}`}
        label={`#${index} ${utxo.address ?? shortId(utxo.txid, 8, 0)}`}
        value={format(utxo.amount, nativeAsset, { hideable: false })}
      />
    ))

  return (
    <BottomSheet.Content>
      <BottomSheet.Header>
        <BottomSheet.Title>{t('Transaction')}</BottomSheet.Title>
      </BottomSheet.Header>
      <BottomSheet.Body className='gap-4'>
        <View className='items-center gap-1'>
          {entry.lines.map(line => (
            <UiText key={line.assetId} variant='headline-small' numberOfLines={1}>
              {signed(line, assetOf(line.assetId))}
            </UiText>
          ))}
        </View>

        <ListGroup>
          <DetailRow label={t('Confirmations')} value={confirmations} />
          {BigInt(entry.fee) > 0n && (
            <DetailRow
              label={t('Fee')}
              value={format(entry.fee, nativeAsset, { full: true, hideable: false })}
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
                <DetailRow
                  key={`${output.address}:${output.assetId}:${index}`}
                  label={output.address || '—'}
                  value={signed(
                    { amount: output.amount, transfer: false },
                    assetOf(output.assetId),
                  )}
                />
              ))}
            </ListGroup>
          </View>
        )}

        <UiText variant='body-small' className='text-muted'>
          {t('Only inputs and outputs tracked by your node are shown below.')}
        </UiText>
        {entry.inputs.length > 0 && (
          <View className='gap-2'>
            <UiText variant='overline2' className='text-muted'>
              {t('Inputs')}
            </UiText>
            <ListGroup>{ioRows(entry.inputs)}</ListGroup>
          </View>
        )}
        {entry.outputs.length > 0 && (
          <View className='gap-2'>
            <UiText variant='overline2' className='text-muted'>
              {t('Outputs')}
            </UiText>
            <ListGroup>{ioRows(entry.outputs)}</ListGroup>
          </View>
        )}
        {!entry.inputs.length && !entry.outputs.length && (
          <UiText variant='body-small' className='text-muted'>
            {t('No tracked inputs or outputs in this transaction.')}
          </UiText>
        )}

        <CopyCard
          label={t('Transaction ID')}
          value={transaction.txid}
          copiedMessage={t('Transaction ID copied')}
        />
        {explorerUrl && <ExplorerButton label={t('View on explorer')} url={explorerUrl} />}
      </BottomSheet.Body>
    </BottomSheet.Content>
  )
}
