import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { type ScopedChain, walletQueries } from '@/api/modules/wallet'
import { QrSharePanel, QrSharePanelSkeleton } from '@/common/QrSharePanel'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

type Props = {
  scopedChain: ScopedChain
  /** The page's way in and its network. */
  header: ReactNode
}

/** The account's address on a network; it takes every asset of that network. */
export function AddressPage({ scopedChain: { chain, scope }, header }: Props) {
  const { t } = useTranslation()
  const receiveAddress = useQuery(walletQueries.receiveAddress(scope))
  const address = receiveAddress.data?.address

  return (
    <UiPage className='gap-4'>
      {header}
      {(() => {
        if (address === undefined && receiveAddress.isError) {
          return (
            <UiEmptyError
              title={t("Couldn't derive a receive address. Try again.")}
              onRetry={() => void receiveAddress.refetch()}
              isRetrying={receiveAddress.isFetching}
            />
          )
        }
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
