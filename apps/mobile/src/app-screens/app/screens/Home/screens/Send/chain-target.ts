import type { Holding, PortfolioAsset } from '@repo/wallet-core'

import type { ScopedChain } from '@/api/modules/wallet'
import type { Token } from '@/app-screens/app/screens/Home/tokens'

/** Where an on-chain send goes, and out of what. */
export type ChainTarget = {
  /** The token sent, with whatever other networks it is on. */
  token: Token
  /** What there is of it on the network the send goes through. */
  holding: Holding
  /** The wallet's own entry of the asset: what can leave to an address. */
  asset: PortfolioAsset
  /** The native asset of the asset's network: what the fee is paid in. */
  feeAsset: PortfolioAsset
  /** The asset's network, with the account. */
  scopedChain: ScopedChain
  address: string
}
