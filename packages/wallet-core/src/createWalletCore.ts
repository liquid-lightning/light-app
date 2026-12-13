import {
  createSessionPendingTransfersStore,
  type PendingTransfersStore,
} from './accounts/pending-transfers/pendingTransfersStore'
import { createAccountsService, type AccountsService } from './accounts/service'
import { CHAIN_STORE_RECORD, createSecureChainStore } from './chains/chain-store/secureChainStore'
import { SentTransactions } from './chains/liquid/adapters/lwk/wallet/sentTransactions'
import {
  createTransactionLabels,
  createTransactionLabelsStore,
} from './chains/liquid/application/transactionLabels'
import { createBuiltInLiquidChains } from './chains/liquid/chains/createBuiltInLiquidChains'
import { createLiquidChainGroup } from './chains/liquid/createLiquidChainGroup'
import { createLiquidAccounts } from './chains/liquid/services/accounts'
import {
  createLiquidPortfolio,
  type LiquidPortfolioService,
} from './chains/liquid/services/portfolio'
import { createLiquidWallet, type LiquidWallet } from './chains/liquid/services/wallet'
import { createChainsService, type ChainsService } from './chains/service'
import { createLocalRootKeyManagerState } from './key-manager/state/local-root'
import {
  createKeyManagerStore,
  keyManagerJsonStoreOptions,
} from './key-manager/storage/keyManagerStore'
import type {
  Clock,
  CryptoPort,
  Http,
  KeyValueStore,
  LiquidNative,
  Logger,
  SecureKeyStore,
  WalletEvents,
} from './ports'
import { createWalletEvents } from './shared/createWalletEvents'
import { createSecureVault } from './vault/createSecureVault'
import { createSecureJsonStore } from './vault/json-store/createSecureJsonStore'
import { createWalletSession } from './wallet-session/createWalletSession'
import type { WalletSession } from './wallet-session/types'

export type CreateWalletCoreInput = {
  clock: Clock
  crypto: CryptoPort
  http: Http
  /** Unencrypted settings and the encrypted vault records (MMKV in the app). */
  kv: KeyValueStore
  logger: Logger
  /** The `@repo/liquid-native` module. */
  lwk: LiquidNative
  /** Holds the vault data key (expo-secure-store in the app). */
  secureKeys: SecureKeyStore
  /**
   * The built-in regtest chain's Esplora URL; defaults to loopback, which on a phone is the
   * phone itself.
   */
  regtestBackendUrl?: string
}

/**
 * The wallet, composed over its ports. Every service except `session` needs an unlocked session
 * and rejects while locked.
 */
export type WalletCore = {
  /** Lock lifecycle: create, unlock after local auth, lock, reset, auto-lock. */
  session: WalletSession
  /** Account groups, wallets and recovery phrases. */
  accounts: AccountsService
  /** Networks and the selected network. */
  chains: ChainsService
  liquid: {
    portfolio: Pick<LiquidPortfolioService, 'getPortfolio' | 'refreshIfStale' | 'refreshPortfolio'>
    wallet: LiquidWallet
  }
  /**
   * Transfers sent from this app and not yet in the scanned activity, per
   * `pendingTransfersStorageKey(accountGroupId, chainId)`. The app adds one after a successful
   * `liquid.wallet.sendTransfer` (with the quote it confirmed) and removes it once the activity
   * shows the txid. In memory: gone after process death.
   */
  pendingTransfers: PendingTransfersStore
  /** State changes: `accountsChanged` on unlock, lock and account edits; `chainChanged`; … */
  events: Pick<WalletEvents, 'on'>
}

export function createWalletCore({
  clock,
  crypto,
  http,
  kv,
  logger,
  lwk,
  regtestBackendUrl,
  secureKeys,
}: CreateWalletCoreInput): WalletCore {
  const events = createWalletEvents()
  const vault = createSecureVault({ clock, crypto, kv, secureKeys })
  const keyManager = createKeyManagerStore({
    clock,
    store: createSecureJsonStore({ ...keyManagerJsonStoreOptions, storage: vault.storage }),
  })
  const chainStore = createSecureChainStore({
    clock,
    store: createSecureJsonStore({ ...CHAIN_STORE_RECORD, storage: vault.storage }),
  })
  const labels = createTransactionLabels(createTransactionLabelsStore(vault.storage))
  const sentTransactions = new SentTransactions({
    clock,
    http,
    logger,
    recordLabel: labels.record,
  })
  const chainGroup = createLiquidChainGroup({
    chains: createBuiltInLiquidChains({ regtestBackendUrl }),
    clock,
    crypto,
    http,
    logger,
    lwk,
    sentTransactions,
  })
  const liquidAccounts = createLiquidAccounts({ chainGroup, chainStore, keyManager })
  const portfolio = createLiquidPortfolio({ accounts: liquidAccounts, chainGroup, clock, logger })

  const session = createWalletSession({
    clock,
    hooks: {
      onCreate: async (storage, { seedMaterial }) => {
        await keyManager.setUnlockedState(
          createLocalRootKeyManagerState({ seedMaterial }, { clock, crypto }),
          storage,
        )
        await chainStore.getUnlockedChainStoreState(storage)
      },
      onLock: () => {
        keyManager.clearUnlockedState()
        void portfolio.forgetScanTarget()
      },
      onUnlock: async storage => {
        await keyManager.loadUnlockedState(storage)
        await chainStore.getUnlockedChainStoreState(storage)
      },
    },
    kv,
    vault,
  })

  session.onUnlocked(() => events.emit('accountsChanged'))
  session.onLocked(() => events.emit('accountsChanged'))

  return {
    accounts: createAccountsService({
      clock,
      crypto,
      events,
      keyManager,
      purgeAccountPortfolio: portfolio.purgeAccountPortfolio,
    }),
    chains: createChainsService({ chainGroups: [chainGroup], chainStore, events }),
    events,
    liquid: {
      portfolio,
      wallet: createLiquidWallet({
        accounts: liquidAccounts,
        chainGroup,
        labels,
        onLocked: session.onLocked,
        sentTransactions,
      }),
    },
    pendingTransfers: createSessionPendingTransfersStore(),
    session,
  }
}
