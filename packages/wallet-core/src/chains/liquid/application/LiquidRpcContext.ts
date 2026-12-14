import type {
  AccountGroupId,
  KeySourceId,
} from '../../../accounts/account-registry/model/identifiers'
import type { PortfolioData } from '../../../accounts/types'
import type { KeyManagerState, UpdateKeyManagerState } from '../../../key-manager/types'
import type { WalletRpcBaseContext } from '../../../wallet-rpc/types'
import type { LiquidChainRecord } from '../chains/LiquidChainRecord'
import type { LiquidIdentityBackend } from './backends/LiquidIdentityBackend'
import type { LiquidWalletBackend } from './backends/LiquidWalletBackend'

/**
 * Defined here (not in `dappAccountScope.ts`) so the RPC context type does not depend on the
 * scope resolver's runtime imports; `dappAccountScope.ts` imports and re-exports these.
 */
export type LiquidDappAccountTarget = {
  accountGroupId: AccountGroupId
  accountGroupIndex: number
  keySourceId?: KeySourceId
}

/** The accounts a dapp session holds on the chain. */
export type LiquidDappAccountScope = {
  /** The account a request that names none runs on. */
  default: LiquidDappAccountTarget | null
  targets: LiquidDappAccountTarget[]
}

export type ReadPortfolioSnapshot = (
  accountGroupId: string,
  chainId: string,
) => Promise<{ data: PortfolioData } | null>

export type LiquidWalletRpcContext = WalletRpcBaseContext & {
  accountScope?: LiquidDappAccountScope
  chain: LiquidChainRecord
  keyManagerState: KeyManagerState
  readPortfolioSnapshot?: ReadPortfolioSnapshot
  updateKeyManagerState?: UpdateKeyManagerState
}

export type LiquidRpcMethodContext = LiquidWalletRpcContext & {
  identityBackend: LiquidIdentityBackend
  walletBackend: LiquidWalletBackend
}
