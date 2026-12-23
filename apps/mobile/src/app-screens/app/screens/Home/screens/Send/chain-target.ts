import type { Holding, PortfolioAsset } from '@repo/wallet-core'

import type { ScopedChain } from '@/api/modules/wallet'

/** Where an on-chain send goes, and out of what. */
export type ChainTarget = {
  holding: Holding
  /** The wallet's own entry of the asset: what can leave to an address. */
  asset: PortfolioAsset
  /** The native asset of the asset's network: what the fee is paid in. */
  feeAsset: PortfolioAsset
  /** The asset's network, with the account. */
  scopedChain: ScopedChain
  address: string
}
