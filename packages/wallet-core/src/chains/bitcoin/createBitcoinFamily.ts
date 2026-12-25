import type { AccountRegistry } from '../../accounts/account-registry/AccountRegistry'
import type { KeyManagerStore } from '../../key-manager/storage/keyManagerStore'
import type { Clock, Http, Logger } from '../../ports'
import type { SecureVaultStorage } from '../../vault/types'
import type { TransactionLabels } from '../../wallet/transactionLabels'
import type { WalletScope } from '../../wallet/types'
import type { ChainFamilyModule } from '../ChainFamilyModule'
import { bitcoinBip84AccountAdapter } from './accounts/bitcoinBip84AccountAdapter'
import type { BitcoinNative } from './adapters/bdk/BitcoinNative'
import { createBitcoinWalletStore } from './adapters/bdk/bitcoinWalletStore'
import { createBitcoinAccounts } from './adapters/bdk/createBitcoinAccounts'
import { createBitcoinTransfers } from './adapters/bdk/createBitcoinTransfers'
import { createBitcoinSentTransactions } from './adapters/bdk/sentTransactions'
import { createBitcoinRpcRouter } from './application/createBitcoinRpcRouter'
import { BITCOIN_FAMILY, bitcoinChainSettingsSchema } from './chains/BitcoinChainRecord'
import { createBitcoinChainIdentifier } from './chains/createBitcoinChainIdentifier'
import { createBuiltInBitcoinChains } from './chains/createBuiltInBitcoinChains'
import { createBitcoinFamilyDapps } from './createBitcoinFamilyDapps'
import { createBitcoinWallet } from './services/wallet'

export type BitcoinFamilyDependencies = {
  /**
   * The wallet's one account registry, built from every family's `accountType` once the families
   * exist; read when an account is recorded.
   */
  accountRegistry: () => AccountRegistry
  clock: Clock
  http: Http
  keyManager: Pick<KeyManagerStore, 'getUnlockedState' | 'updateUnlockedState'>
  labels: TransactionLabels
  logger: Logger
  /** The Bitcoin crate of `@repo/wallet-native`. */
  native: BitcoinNative
  /** The session's lock announcement: the loaded wallets are forgotten. */
  onLocked: (listener: () => void) => () => void
  /** An account's coins on a chain moved: its balance is to be read again. */
  outdateBalance: (scope: WalletScope) => void
  /** The vault: each account's wallet state is kept there. */
  storage: () => SecureVaultStorage
}

/** The Bitcoin family: its networks, its BIP-84 accounts on BDK and its WalletConnect dapps. */
export function createBitcoinFamily({
  accountRegistry,
  clock,
  http,
  keyManager,
  labels,
  logger,
  native,
  onLocked,
  outdateBalance,
  storage,
}: BitcoinFamilyDependencies): ChainFamilyModule<typeof BITCOIN_FAMILY> {
  const builtInChains = createBuiltInBitcoinChains()
  const sentTransactions = createBitcoinSentTransactions({
    clock,
    http,
    logger,
    native,
    outdateBalance,
    recordLabel: labels.record,
  })
  const accounts = createBitcoinAccounts({
    accountRegistry,
    keyManager,
    logger,
    native,
    onLocked,
    sentTransactions,
    store: createBitcoinWalletStore(storage),
  })
  const transfers = createBitcoinTransfers({ accounts, native, sentTransactions })

  return {
    accountType: bitcoinBip84AccountAdapter,
    builtInChains,
    chainSettingsSchema: bitcoinChainSettingsSchema,
    dapps: createBitcoinFamilyDapps({
      accounts,
      keyManager,
      router: createBitcoinRpcRouter({ accounts, logger, native, sentTransactions, transfers }),
    }),
    family: BITCOIN_FAMILY,
    identifyChain: createBitcoinChainIdentifier({ http }),
    purgeAccount: accounts.purgeAccount,
    wallet: createBitcoinWallet({ accounts, native, sentTransactions, transfers }),
  }
}
