import type { WalletRpcBaseContext, WalletRpcDispatcher } from '../wallet-rpc/types'
import type { ChainGroupId, ChainRecord } from './ChainRecord'

export type ChainGroup<
  TContext extends WalletRpcBaseContext = WalletRpcBaseContext,
  TChain extends ChainRecord = ChainRecord,
> = {
  chains: readonly TChain[]
  id: ChainGroupId
  /** A `WalletMethodRegistry<TContext>` (wallet-methods) is this dispatcher type. */
  walletRpcDispatcher: WalletRpcDispatcher<TContext>
}
