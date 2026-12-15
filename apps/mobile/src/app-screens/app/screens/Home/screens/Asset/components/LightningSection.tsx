import type { LightningScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { LightningAssetCard } from '@/app-screens/app/screens/Home/lightning/components/LightningAssetCard'
import { useLightningBalances } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-balances'
import { LightningCustodyLabel } from '@/common/Lightning/LightningCustodyLabel'
import { useLightning } from '@/common/Lightning/use-lightning'

type Props = { rawAssetId: string }

/**
 * The asset on the account's Lightning node (plan §7.0): its amounts, Top up,
 * Withdraw, "Open {asset} channel" and, for an issued asset, the fee balance
 * that gates its channel. Nothing unless Lightning is on and moves the asset.
 */
export function LightningSection({ rawAssetId }: Props) {
  const { scope } = useHome()
  const lightning = useLightning(scope)

  if (!lightning.isEnabled) return null

  return <RunningLightningSection scope={scope} rawAssetId={rawAssetId} />
}

function RunningLightningSection({ scope, rawAssetId }: Props & { scope: LightningScope }) {
  const { t } = useTranslation()
  const status = useQuery(lightningQueries.status(scope, 'active')).data
  const isRunning = status?.state === 'on'
  const { rows, native } = useLightningBalances(scope, isRunning)
  const row = rows?.find(candidate => candidate.rawAssetId === rawAssetId)

  // The Home card shows how the node is doing; here the asset shows once there is something to show.
  if (status?.state !== 'on' || !row || !native) return null

  return (
    <View className='gap-2'>
      <LightningAssetCard title={t('Lightning')} balance={row} nativeAsset={native} />
      <LightningCustodyLabel custody={status.custody} className='px-1' />
    </View>
  )
}
