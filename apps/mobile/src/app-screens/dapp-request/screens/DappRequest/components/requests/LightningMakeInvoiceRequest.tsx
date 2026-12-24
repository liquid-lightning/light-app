import type { ConfirmationRequest, LightningMakeInvoiceConfirmationData } from '@repo/wallet-core'
import { ListGroup, Separator } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { ConfirmationPage } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationPage'
import { ConfirmationRow } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import { PreparingRequest } from '@/app-screens/dapp-request/screens/DappRequest/components/PreparingRequest'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-respond'
import { useSignerName } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-signer-name'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'

import { TextBlock } from './TextBlock'

type Props = {
  id: string
  request: ConfirmationRequest
  data: LightningMakeInvoiceConfirmationData
}

/**
 * A dapp asks this account's node for an invoice. It moves no funds, so an asset the node's list
 * can't name reads as its shortened id in base units.
 */
export function LightningMakeInvoiceRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const signerName = useSignerName()
  const { format } = useMsatFormat()
  const assets = useLightningAssets(data.scope)
  const listed = assets.find(data.assetId)

  // Only the node's asset list can still name the invoice's asset.
  if (!listed && assets.providerAssets.isPending) return <PreparingRequest />

  const asset = listed ?? assets.assetOf(data.assetId)
  const amount =
    data.amount === null ? t('Any amount') : format(data.amount, asset, { hideable: false })

  return (
    <ConfirmationPage
      request={request}
      title={t('Create an invoice?')}
      statement={t('The dapp gets an invoice that pays this account. Creating it moves no funds.')}
      signer={t('Invoice for {{account}}', {
        account: signerName({ account: data.account, accountGroupId: data.scope.accountGroupId }),
      })}
      confirmLabel={t('Create')}
      onConfirm={() => respond()}
    >
      <ListGroup>
        <ConfirmationRow label={t('Amount')} value={amount} />
        <Separator />
        <ConfirmationRow label={t('Asset')} value={listed?.name ?? asset.symbol} />
      </ListGroup>
      {data.description !== '' && (
        <TextBlock title={t('Description')} isByDapp>
          {data.description}
        </TextBlock>
      )}
    </ConfirmationPage>
  )
}
