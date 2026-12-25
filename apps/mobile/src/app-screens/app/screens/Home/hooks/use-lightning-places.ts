import { useLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import { hasLightningPart } from '@/app-screens/app/screens/Home/asset-lightning'
import { heldPlacesOf, type Token } from '@/app-screens/app/screens/Home/tokens'

/** The token's networks where Lightning is on and takes part in it: only those read a node. */
export function useLightningPlaces(token: Token) {
  const lightningChains = useLightningChains()

  return heldPlacesOf(token).filter(
    ({ holding }) =>
      hasLightningPart(holding) &&
      lightningChains.some(
        ({ isEnabled, scopedChain }) => isEnabled && scopedChain.chain.id === holding.chainId,
      ),
  )
}
