import type { ComponentProps } from 'react'

import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { LightningScreen } from '@/app-screens/app/components/LightningScreen'
import { useAccountNetworkLabel } from '@/app-screens/app/screens/Settings/screens/Account/Lightning/hooks/use-account-network-label'

/** A page of the node's own tools, which says whose node it is under its title. */
export function AdvancedScreen(props: Omit<ComponentProps<typeof LightningScreen>, 'subtitle'>) {
  return <LightningScreen {...props} subtitle={useAccountNetworkLabel(useLightningRouteChain())} />
}
