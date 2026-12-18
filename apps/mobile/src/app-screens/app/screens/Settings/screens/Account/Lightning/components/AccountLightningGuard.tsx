import type { PropsWithChildren } from 'react'

import { LightningRouteGuard } from '@/app-screens/app/components/LightningRouteGuard'

import { useAccountLightningChain } from './AccountLightningChainGuard'

/**
 * The guard of an account's Lightning tools in Settings (its channels, invoices
 * and Advanced) on the network the branch works on: only while the account
 * enabled Lightning there; otherwise back to the account's Lightning on that
 * network.
 */
export function AccountLightningGuard({ children }: PropsWithChildren) {
  const lightningChain = useAccountLightningChain()
  const { accountGroupId, chainId } = lightningChain.scope

  // Whether the network offers Lightning, and whether it is on, is the shared gate's to read.
  return (
    <LightningRouteGuard
      lightningChain={lightningChain}
      exitHref={{
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]',
        params: { accountGroupId, chainId },
      }}
    >
      {children}
    </LightningRouteGuard>
  )
}
