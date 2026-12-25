import type { Msat } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Stack } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { RequestAmountStep } from '@/app-screens/app/components/RequestAmountStep'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'

import type { NativeRequest } from './PaymentForm'

type Props = {
  request: NativeRequest
  native: LightningDisplayAsset
  amount: Msat | null
  onBack: () => void
  onSubmit: (amount: Msat) => void
}

/** How much to pay a request that names no amount, out of this account's channels. */
export function PaymentAmount({ native, ...rest }: Props) {
  const { scope } = useLightningRouteChain()
  const balances = useQuery(lightningQueries.balances(scope))

  return (
    <>
      <Stack.Screen options={{ gestureEnabled: false }} />
      <RequestAmountStep
        {...rest}
        native={native}
        canSend={balances.data?.assets.find(({ assetId }) => assetId === native.assetId)?.canSend}
      />
    </>
  )
}
