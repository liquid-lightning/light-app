import type { LightningInvoice } from '@repo/wallet-core'
import { Button, Spinner } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import {
  type LightningDisplayAsset,
  useLightningAssets,
} from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { UiText } from '@/ui/UiText'

import { CreatedInvoice } from './components/CreatedInvoice'
import { InvoiceForm } from './components/InvoiceForm'

type Created = { invoice: LightningInvoice; asset: LightningDisplayAsset }

type Props = {
  /** Preselected once the node lists it. */
  requestedAssetId: string | undefined
}

/** Receive over Lightning: create an invoice, then follow it until it is paid or expires. */
export function LightningPanel({ requestedAssetId }: Props) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const assets = useLightningAssets(scope)
  const [created, setCreated] = useState<Created | null>(null)
  const [native] = assets.all

  if (created) {
    return (
      <CreatedInvoice
        created={created.invoice}
        asset={created.asset}
        onNew={() => setCreated(null)}
      />
    )
  }

  // The native asset comes with the wallet's first sync; issued assets join once the node lists them.
  if (!native) {
    return (
      <UiText variant='body-medium' className='text-muted'>
        {t('Lightning invoices can be created once the balance has synced.')}
      </UiText>
    )
  }

  // The form picks its asset once, so a requested issued asset waits for the node's list.
  const awaitsRequested =
    requestedAssetId !== undefined &&
    requestedAssetId !== native.rawAssetId &&
    assets.providerAssets.isPending

  return (
    <View className='gap-4'>
      {assets.providerAssets.isPending && (
        <Spinner size='sm' accessibilityLabel={t('Loading the Lightning assets')} />
      )}
      {assets.providerAssets.isError && (
        <View className='flex-row items-center gap-2'>
          <UiText variant='body-small' className='text-muted flex-1'>
            {t("Couldn't read the node's assets. Try again.")}
          </UiText>
          <Button variant='ghost' size='sm' onPress={() => void assets.providerAssets.refetch()}>
            {t('Try again')}
          </Button>
        </View>
      )}
      {!awaitsRequested && (
        <InvoiceForm
          assets={[native, ...assets.issued]}
          initialAssetId={requestedAssetId}
          onCreated={(invoice, asset) => setCreated({ invoice, asset })}
        />
      )}
    </View>
  )
}
