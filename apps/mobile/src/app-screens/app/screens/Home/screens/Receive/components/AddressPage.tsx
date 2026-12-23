import type { Holding } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { type ScopedChain, walletQueries } from '@/api/modules/wallet'
import { AssetIcon } from '@/common/AssetIcon'
import { QrSharePanel, QrSharePanelSkeleton } from '@/common/QrSharePanel'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

type Props = {
  scopedChain: ScopedChain
  /** The asset it was opened for; null until the account's assets are read. */
  holding: Holding | null
}

/** The account's address on the asset's network; it takes every asset of that network. */
export function AddressPage({ scopedChain: { chain, scope }, holding }: Props) {
  const { t } = useTranslation()
  const receiveAddress = useQuery(walletQueries.receiveAddress(scope))
  const address = receiveAddress.data?.address
  const title = holding
    ? t('{{symbol}} on {{network}}', { network: chain.name, symbol: holding.symbol })
    : chain.name

  if (address === undefined && receiveAddress.isError) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't derive a receive address. Try again.")}
          onRetry={() => void receiveAddress.refetch()}
          isRetrying={receiveAddress.isFetching}
        />
      </UiPage>
    )
  }

  return (
    <UiPage className='gap-4'>
      <View className='flex-row items-center justify-center gap-2'>
        {holding && <AssetIcon assetId={holding.assetId} size={28} />}
        <UiText variant='title-medium'>{title}</UiText>
      </View>
      {(() => {
        if (address === undefined) {
          return (
            <UiSkeleton label={t('Loading the receive address')}>
              <QrSharePanelSkeleton />
            </UiSkeleton>
          )
        }

        return (
          <QrSharePanel
            value={address}
            qrLabel={t('QR code of this address')}
            copiedMessage={t('Address copied')}
            shareFailedMessage={t("Couldn't share the address.")}
          />
        )
      })()}
      <UiText variant='body-small' className='text-muted px-6 text-center'>
        {t('Only send assets on {{network}} to this address.', { network: chain.name })}
      </UiText>
    </UiPage>
  )
}
