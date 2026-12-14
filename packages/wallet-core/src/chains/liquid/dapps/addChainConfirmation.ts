import type { DappRequester } from '../../../dapps/contract'
import { hasKind } from '../../../shared/guards'

export const LIQUID_ADD_CHAIN_CONFIRMATION_KIND = 'liquid.addChain'

/** The Liquid network a dapp proposes, as the add-network page shows it. */
export type LiquidAddChainConfirmationData = {
  kind: typeof LIQUID_ADD_CHAIN_CONFIRMATION_KIND
  requester: DappRequester
  name: string
  network: string
  backendUrl: string
  explorerUrl?: string
  /** The backend learns the account's extended public key, not only the addresses it looks up. */
  waterfalls: boolean
}

export function isLiquidAddChainConfirmationData(
  data: unknown,
): data is LiquidAddChainConfirmationData {
  return hasKind(data, LIQUID_ADD_CHAIN_CONFIRMATION_KIND)
}
