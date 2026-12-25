import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { AssetIcon } from '@/common/AssetIcon'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { QrSharePanel, QrSharePanelSkeleton } from '@/common/QrSharePanel'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiLinkButtonAccent from '@/ui/UiLinkButton/accent'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

type Props = {
  asset: LightningDisplayAsset
  /** What pays the node's fees. */
  native: LightningDisplayAsset
}

/** A fresh on-chain address of the node for the asset (light-app `ReceiveSheet`). */
export function NodeAddress({ asset, native }: Props) {
  const { t } = useTranslation()
  const { chain, scope } = useLightningRouteChain()
  const errorMessage = useLightningErrorMessage()
  // light-app derives an address as the sheet opens; each read derives a new one.
  const address = useQuery(lightningQueries.nodeReceiveAddress(scope, asset.assetId))

  if (address.data === undefined && address.isError) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't generate an address")}
          description={errorMessage.ofError(
            address.error,
            t('Something went wrong while asking the node for an address. Try again.'),
          )}
          onRetry={() => void address.refetch()}
          isRetrying={address.isFetching}
        />
      </UiPage>
    )
  }

  return (
    <UiPage className='gap-4'>
      <View className='flex-row items-center justify-center gap-2'>
        <AssetIcon assetId={asset.assetId} size={28} />
        <UiText variant='title-medium'>
          {t('{{symbol}} on your node', { symbol: asset.symbol })}
        </UiText>
      </View>
      {(() => {
        if (address.data === undefined || address.isFetching) {
          return (
            <UiSkeleton label={t('Generating address…')}>
              <QrSharePanelSkeleton />
            </UiSkeleton>
          )
        }

        return (
          <QrSharePanel
            value={address.data}
            qrLabel={t('QR code of this address')}
            copiedMessage={t('Address copied')}
            shareFailedMessage={t("Couldn't share the address.")}
          />
        )
      })()}
      <UiText variant='body-small' className='text-muted px-6 text-center'>
        {asset.isNative
          ? t('Only send {{symbol}} on {{network}} to this address.', {
              network: chain.name,
              symbol: asset.symbol,
            })
          : t(
              'Only send assets on {{network}} to this address. {{native}} sent here goes to the fee balance.',
              { native: native.symbol, network: chain.name },
            )}
      </UiText>
      <UiLinkButtonAccent
        size='sm'
        hitSlop={12}
        className='self-center'
        isDisabled={address.isFetching}
        onPress={() => void address.refetch()}
      >
        {t('Generate new address')}
      </UiLinkButtonAccent>
    </UiPage>
  )
}
