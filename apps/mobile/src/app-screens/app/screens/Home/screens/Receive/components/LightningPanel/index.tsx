import type { AssetId, LightningInvoice, LightningScope } from '@repo/wallet-core'
import { Alert, Button, SkeletonGroup } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import {
  type LightningDisplayAsset,
  useLightningAssets,
} from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'

import { CreatedInvoice } from './components/CreatedInvoice'
import { InvoiceForm } from './components/InvoiceForm'

type Created = { invoice: LightningInvoice; asset: LightningDisplayAsset }

type Props = {
  /** The account and network whose node receives. */
  scope: LightningScope
  /** Preselected once the node lists it. */
  requestedAssetId: AssetId | undefined
}

/** Receive over Lightning: create an invoice, then follow it until it is paid or expires. */
export function LightningPanel({ scope, requestedAssetId }: Props) {
  const { t } = useTranslation()
  const assets = useLightningAssets(scope)
  const [created, setCreated] = useState<Created | null>(null)
  const [native] = assets.all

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

  // The native asset comes with the wallet's first sync; issued assets join once the node lists them.
  if (!native) {
    return (
      <Alert status='accent'>
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Description>
            {t('Lightning invoices can be created once the balance has synced.')}
          </Alert.Description>
        </Alert.Content>
      </Alert>
    )
  }

  // The form picks its asset once, so a requested issued asset waits for the node's list.
  const awaitsRequested =
    requestedAssetId !== undefined &&
    requestedAssetId !== native.assetId &&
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
      {!awaitsRequested && (
        <InvoiceForm
          scope={scope}
          assets={[native, ...assets.issued]}
          initialAssetId={requestedAssetId}
          onCreated={(invoice, asset) => setCreated({ invoice, asset })}
        />
      )}
    </View>
  )
}
