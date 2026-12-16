import type { ConfirmationRequest, LightningPayInvoiceConfirmationData } from '@repo/wallet-core'
import { Alert, Button, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { ConfirmationLayout } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationLayout'
import { ConfirmationPage } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationPage'
import { ConfirmationSection } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import { PreparingRequest } from '@/app-screens/dapp-request/screens/DappRequest/components/PreparingRequest'
import { useConfirmationEntry } from '@/app-screens/dapp-request/screens/DappRequest/confirmation-entry'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-respond'
import { RequestPreview } from '@/common/lightning/RequestPreview'
import {
  type LightningDisplayAsset,
  useLightningAssets,
} from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { walletCore } from '@/core/wallet'

type Props = { id: string; request: ConfirmationRequest; data: LightningPayInvoiceConfirmationData }

/**
 * A dapp asks this account's node to pay a Lightning request, Automatic. The page waits for the
 * request's asset: an amount is never shown in a unit the wallet cannot name.
 */
export function LightningPayInvoiceRequest({ id, request, data }: Props) {
  const assets = useLightningAssets(data.scope)
  const asset = assets.find(data.assetId)

  if (asset) return <PayInvoice id={id} request={request} data={data} asset={asset} />

  // Only the node's asset list can still name the request's asset.
  if (assets.providerAssets.isPending) return <PreparingRequest />

  return (
    <AssetUnavailable
      request={request}
      network={data.network}
      isError={assets.providerAssets.isError}
      onRetry={() => void assets.providerAssets.refetch()}
    />
  )
}

function PayInvoice({ id, request, data, asset }: Props & { asset: LightningDisplayAsset }) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const { format } = useMsatFormat()

  return (
    <ConfirmationPage
      request={request}
      network={data.network}
      title={t('Pay {{amount}}', { amount: format(data.amount, asset) })}
      signer={t('Paying from {{account}}', { account: data.account })}
      confirmLabel={t('Pay')}
      onConfirm={() => respond()}
    >
      <RequestPreview request={data.request} requestAsset={asset} />
      <ConfirmationSection title={t('Pay with')}>
        <ListGroup.Item>
          <ListGroup.ItemContent>
            <ListGroup.ItemTitle>{t('Automatic')}</ListGroup.ItemTitle>
            <ListGroup.ItemDescription>
              {t('Directly in {{symbol}}, or through a swap if you hold too little.', {
                symbol: asset.symbol,
              })}
            </ListGroup.ItemDescription>
          </ListGroup.ItemContent>
        </ListGroup.Item>
      </ConfirmationSection>
    </ConfirmationPage>
  )
}

/** The request's asset can't be named: the node's list failed to load, or it doesn't list it. */
function AssetUnavailable({
  request,
  network,
  isError,
  onRetry,
}: {
  request: ConfirmationRequest
  network: string
  isError: boolean
  onRetry: () => void
}) {
  const { t } = useTranslation()
  const { id } = useConfirmationEntry()
  const message = isError
    ? t("Couldn't read the node's assets. Try again.")
    : t("The Lightning service doesn't support this invoice's asset.")

  return (
    <ConfirmationLayout
      requester={request.requester}
      network={network}
      title={t('Pay over Lightning')}
      footer={
        <View className='flex-row gap-3'>
          <Button
            variant='secondary'
            className='flex-1'
            onPress={() => walletCore.confirmations.dismiss(id)}
          >
            <Button.Label>{request.rejectLabel ?? t('Reject')}</Button.Label>
          </Button>
          {isError && (
            <Button className='flex-1' onPress={onRetry}>
              <Button.Label>{t('Try again')}</Button.Label>
            </Button>
          )}
        </View>
      }
    >
      <Alert status='danger'>
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>{message}</Alert.Title>
        </Alert.Content>
      </Alert>
    </ConfirmationLayout>
  )
}
