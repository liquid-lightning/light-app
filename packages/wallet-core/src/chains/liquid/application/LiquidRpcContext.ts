import type { AccountGroupId } from '../../../accounts/account-registry/model/identifiers'
import type { DappAccountScope } from '../../../dapps/dappAccountScope'
import type { KeyManagerState, UpdateKeyManagerState } from '../../../key-manager/types'
import type { WalletRpcBaseContext } from '../../../wallet-rpc/types'
import type { PortfolioData } from '../../../wallet/types'
import type { LiquidChainRecord } from '../chains/LiquidChainRecord'
import type { LiquidIdentityBackend } from './backends/LiquidIdentityBackend'
import type { LiquidWalletBackend } from './backends/LiquidWalletBackend'

/** The last scanned portfolio of an account on a chain; null before its first scan. */
export type ReadPortfolioSnapshot = (
  accountGroupId: AccountGroupId,
  chainId: string,
) => Promise<{ data: PortfolioData } | null>

export type LiquidWalletRpcContext = WalletRpcBaseContext & {
  accountScope?: DappAccountScope
  chain: LiquidChainRecord
  keyManagerState: KeyManagerState
  readPortfolioSnapshot?: ReadPortfolioSnapshot
  updateKeyManagerState?: UpdateKeyManagerState
}

export type LiquidRpcMethodContext = LiquidWalletRpcContext & {
  identityBackend: LiquidIdentityBackend
  walletBackend: LiquidWalletBackend
}
