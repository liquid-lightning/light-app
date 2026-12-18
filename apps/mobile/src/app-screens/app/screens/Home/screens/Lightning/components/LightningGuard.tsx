import { Redirect, useLocalSearchParams } from 'expo-router'
import type { PropsWithChildren } from 'react'

import { useWalletSelection } from '@/api/modules/wallet'
import { LightningRouteGuard } from '@/app-screens/app/components/LightningRouteGuard'

/**
 * The guard of Home's Lightning routes: the branch works on the chain its URL
 * names (`chainId`), which must be one of the selected networks, for the
 * selected account; Lightning stays invisible (back to Home) unless that
 * account enabled it there.
 */
export function LightningGuard({ children }: PropsWithChildren) {
  // The branch's layout has no route of its own to type the param by.
  const { chainId } = useLocalSearchParams<{ chainId?: string | string[] }>()
  const { selected } = useWalletSelection()
  // The id comes from the URL: only a selected network is trusted.
  const lightningChain = selected.find(({ chain }) => chain.id === chainId)

  if (!lightningChain) return <Redirect href='/' />

  return (
    <LightningRouteGuard lightningChain={lightningChain} exitHref='/'>
      {children}
    </LightningRouteGuard>
  )
}
