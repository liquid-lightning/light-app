import type { PortfolioSnapshot } from '@repo/wallet-core'
import type { UseQueryResult } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { BalanceHeadline } from '@/app-screens/app/screens/Home/components/BalanceHeadline'
import { PortfolioPlaceholder } from '@/app-screens/app/screens/Home/components/PortfolioPlaceholder'

import { SyncStatus } from './SyncStatus'

type Props = {
  portfolio: UseQueryResult<PortfolioSnapshot>
  isRefreshing: boolean
}

/** The native asset's balance with the state of the last sync. */
export function BalanceSection({ portfolio, isRefreshing }: Props) {
  const { t } = useTranslation()
  const snapshot = portfolio.data

  return (
    <View className='items-center gap-2'>
      {(() => {
        const nativeAsset = snapshot?.data?.assets.find(asset => asset.isNative)

        if (!nativeAsset) {
          return <PortfolioPlaceholder portfolio={portfolio} emptyText={t('No assets yet')} />
        }

        return (
          <BalanceHeadline
            label={t('Wallet balance')}
            amountSats={nativeAsset.amountSats}
            decimals={nativeAsset.decimals}
            symbol={nativeAsset.symbol}
          />
        )
      })()}
      {snapshot && (
        <SyncStatus isSyncing={snapshot.isSyncing || isRefreshing} syncedAt={snapshot.syncedAt} />
      )}
    </View>
  )
}
