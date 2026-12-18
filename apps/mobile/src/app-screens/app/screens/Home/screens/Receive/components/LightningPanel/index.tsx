import type { AssetId, LightningInvoice, LightningScope } from '@repo/wallet-core'
import { Alert, Button, SkeletonGroup } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import {
  type LightningDisplayAsset,
  useLightningAssets,
} from '@/common/lightning/use-lightning-assets'

import { CreatedInvoice } from './components/CreatedInvoice'
import { InvoiceForm } from './components/InvoiceForm'

type Created = { invoice: LightningInvoice; asset: LightningDisplayAsset }

type Props = {
  /** The account and network whose node receives. */
  scope: LightningScope
  /** The assets the node has a live channel in: the only ones an invoice can ask for. */
  channelAssetIds: readonly AssetId[]
  /** Preselected once the node lists it. */
  requestedAssetId: AssetId | undefined
}

/**
 * Receive over Lightning in an asset the node has a live channel in: create an
 * invoice, then follow it until it is paid or expires.
 */
export function LightningPanel({ scope, channelAssetIds, requestedAssetId }: Props) {
  const { t } = useTranslation()
  const assets = useLightningAssets(scope)
  const [created, setCreated] = useState<Created | null>(null)
  const [first, ...others] = assets.all.filter(asset => channelAssetIds.includes(asset.assetId))

  if (created) {
    return (
      <CreatedInvoice
        scope={scope}
        created={created.invoice}
        asset={created.asset}
        onNew={() => setCreated(null)}
      />
    )
  }

  // The form picks its asset once, so a requested issued asset waits for the node's list.
  const awaitsRequested =
    requestedAssetId !== undefined &&
    requestedAssetId !== assets.native?.assetId &&
    assets.providerAssets.isPending

  return (
    <View className='gap-4'>
      {assets.providerAssets.isPending && (
        // The asset picker, and while the form waits for it, the form's first fields.
        <SkeletonGroup className='gap-6' accessibilityLabel={t('Loading the Lightning assets')}>
          {Array.from({ length: awaitsRequested ? 3 : 1 }, (_, index) => (
            <View key={index} className='gap-2'>
              <SkeletonGroup.Item className='h-5 w-24 rounded-md' />
              <SkeletonGroup.Item className='h-12 rounded-2xl' />
            </View>
          ))}
        </SkeletonGroup>
      )}
      {assets.providerAssets.isError && (
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{t("Couldn't read the node's assets. Try again.")}</Alert.Title>
          </Alert.Content>
          <Button
            variant='secondary'
            size='sm'
            onPress={() => void assets.providerAssets.refetch()}
          >
            {t('Try again')}
          </Button>
        </Alert>
      )}
      {!awaitsRequested && first && (
        <InvoiceForm
          scope={scope}
          assets={[first, ...others]}
          initialAssetId={requestedAssetId}
          onCreated={(invoice, asset) => setCreated({ invoice, asset })}
        />
      )}
    </View>
  )
}
