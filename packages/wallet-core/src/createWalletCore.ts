import { createAccountRegistry } from './accounts/account-registry'
import type { AccountModelState } from './accounts/account-registry/model/account-model'
import {
  createSessionPendingTransfersStore,
  type PendingTransfersStore,
} from './accounts/pending-transfers/pendingTransfersStore'
import { createAccountsService, type AccountsService } from './accounts/service'
import { createBitcoinFamily } from './chains/bitcoin/createBitcoinFamily'
import { CHAIN_STORE_RECORD, createSecureChainStore } from './chains/chain-store/secureChainStore'
import type { ChainFamilyRegistry } from './chains/ChainFamilyModule'
import { CHAIN_FAMILIES } from './chains/families'
import { createLiquidFamily } from './chains/liquid/createLiquidFamily'
import { createChainsService, type ChainsService } from './chains/service'
import {
  type Confirmations,
  createConfirmationQueue,
} from './confirmations/createConfirmationQueue'
import type { DappProvider } from './dapps/contract'
import { createDappProvider } from './dapps/createDappProvider'
import { createDappChains } from './dapps/dappChains'
import { createDappSessions, type DappSessions } from './dapps/dappSessions'
import { createDappSessionStore } from './dapps/dappSessionStore'
import { createLocalRootKeyManagerState } from './key-manager/state/local-root'
import {
  createKeyManagerStore,
  keyManagerJsonStoreOptions,
} from './key-manager/storage/keyManagerStore'
import { createLightningAccountSecret, deriveNodeMnemonic } from './lightning/accountSecret'
import { createLightningService, type LightningService } from './lightning/createLightningService'
import { createLightningNodeRecords, createLightningNodesStore } from './lightning/nodeRecords'
import { createEmberClient } from './lightning/providers/ember/createEmberClient'
import type { LightningSetup } from './lightning/providers/ember/emberTypes'
import { createPortfolioService, type PortfolioService } from './portfolio/createPortfolioService'
import {
  createMemoryPortfolioSnapshotStore,
  portfolioKey,
} from './portfolio/portfolioSnapshotStore'
import type {
  Clock,
  CryptoPort,
  Http,
  KeyValueStore,
  WalletNative,
  Logger,
  SecureKeyStore,
  WalletEvents,
} from './ports'
import { createWalletEvents } from './shared/createWalletEvents'
import { createSecureVault } from './vault/createSecureVault'
import { createSecureJsonStore } from './vault/json-store/createSecureJsonStore'
import { createWalletSession } from './wallet-session/createWalletSession'
import type { WalletSession } from './wallet-session/types'
import { createWalletService, type WalletService } from './wallet/createWalletService'
import { createKeyedSend } from './wallet/keyedSend'
import { createTransactionLabels } from './wallet/transactionLabels'

export type CreateWalletCoreInput = {
  clock: Clock
  crypto: CryptoPort
  http: Http
  /**
   * The Lightning provider's deployment per CAIP-2 chain id, shared by every family. Absent, or
   * without an entry for a chain: the chain answers `no-service-for-chain`.
   */
  lightning?: LightningSetup
  /** Unencrypted settings and the encrypted vault records (MMKV in the app). */
  kv: KeyValueStore
  logger: Logger
  /** The `@repo/wallet-native` module: each family reaches its own crate of it. */
  native: WalletNative
  /** Holds the vault data key (expo-secure-store in the app). */
  secureKeys: SecureKeyStore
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
  /** Networks of every family, and the selected network of each family. */
  chains: ChainsService
  /** The same wallet flows on every chain family, for one (account, chain) scope at a time. */
  wallet: WalletService
  /** The portfolio of one (account, chain) scope, of any family. */
  portfolio: PortfolioService
  /**
   * Transfers sent from this app and not yet in the scanned activity, per
   * `pendingTransfersStorageKey(accountGroupId, chainId)`. The app adds one after a successful
   * `wallet.sendTransfer` (with the quote it confirmed) and removes it once the activity shows
   * the txid. In memory: gone after process death.
   */
  pendingTransfers: PendingTransfersStore
  /**
   * State changes: `accountsChanged` on unlock, lock and account edits; `chainChanged`;
   * `dappSessionsUpdated`; `lightningChanged`; …
   */
  events: Pick<WalletEvents, 'on'>
  /**
   * The confirmation on screen for dapp requests, one at a time, and the dapps waiting for an
   * unlock. Every queued and active entry is rejected when the session locks.
   */
  confirmations: Confirmations
  /**
   * The wallet as a CAIP Multichain API provider, for dapp transports. A request other than a
   * read waits up to `UNLOCK_WAIT_TIMEOUT_MS` for an unlock; a read while locked rejects with
   * 4100 at once.
   */
  dapps: DappProvider
  /** Connected dapps, as the wallet's settings show and edit them. */
  dappSessions: DappSessions
  /**
   * Lightning per (account, chain), on chains whose family offers it. Connections close on lock
   * and `suspend()` except during a payment; emits `lightningChanged`.
   */
  lightning: LightningService
}

export function createWalletCore({
  clock,
  crypto,
  http,
  kv,
  lightning: lightningSetup,
  logger,
  native,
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
  const labels = createTransactionLabels(vault.storage)
  const snapshots = createMemoryPortfolioSnapshotStore()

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
      onLock: () => keyManager.clearUnlockedState(),
      onUnlock: async storage => {
        await keyManager.loadUnlockedState(storage)
        await chainStore.getUnlockedChainStoreState(storage)
      },
    },
    kv,
    vault,
  })

  session.onUnlocked(() => events.emit('accountsChanged', { cause: 'unlock' }))
  session.onLocked(() => events.emit('accountsChanged', { cause: 'lock' }))

  const keyedSend = createKeyedSend({ onLocked: session.onLocked })
  // Built from the families' account types below; the families read it only once in use.
  const accountRegistry = () => registry
  const families = {
    liquid: createLiquidFamily({
      accountRegistry,
      clock,
      http,
      keyedSend,
      keyManager,
      labels,
      logger,
      lwk: native,
      readPortfolioSnapshot: scope => snapshots.load(portfolioKey(scope)),
    }),
    bitcoin: createBitcoinFamily({
      accountRegistry,
      clock,
      http,
      keyManager,
      labels,
      logger,
      native,
      onLocked: session.onLocked,
      storage: vault.storage,
    }),
  } satisfies ChainFamilyRegistry
  const familyModules = CHAIN_FAMILIES.map(family => families[family])
  const registry = createAccountRegistry({
    accountTypes: familyModules.map(({ accountType }) => accountType),
    clock,
    crypto,
  })

  const chains = createChainsService({ chainStore, events, families })
  const listChains = async () => (await chains.getState()).chains
  const wallet = createWalletService({ families, keyedSend, labels, listChains })
  const portfolio = createPortfolioService({
    clock,
    logger,
    resolveScan: wallet.portfolioScan,
    store: snapshots,
  })

  session.onLocked(() => portfolio.forgetScanned())

  const confirmationQueue = createConfirmationQueue({
    crypto,
    isUnlocked: () => keyManager.getCachedState() !== null,
    session,
  })
  const getAccountModel = () => keyManager.getCachedState()?.accountModel ?? null
  const updateAccountModel = async (
    update: (accountModel: AccountModelState) => AccountModelState,
  ): Promise<AccountModelState> =>
    (
      await keyManager.updateUnlockedState(state => ({
        ...state,
        accountModel: update(state.accountModel),
      }))
    ).accountModel
  // One Lightning provider for every family; each family adds only its chain parts.
  const lightning = createLightningService({
    client:
      lightningSetup?.client ??
      createEmberClient({
        accountSecret: createLightningAccountSecret({ keyManager }),
        clock,
        deriveNodeMnemonic: (walletMnemonic, derivation) =>
          deriveNodeMnemonic(native, walletMnemonic, derivation),
        endpoints: lightningSetup?.endpoints ?? {},
        native,
        storage: vault.storage,
      }),
    clock,
    crypto,
    events,
    families,
    listChains,
    logger,
    onLocked: session.onLocked,
    records: createLightningNodeRecords(createLightningNodesStore(vault.storage)),
  })
  const dappChains = createDappChains({ families, listChains })
  const dappSessionStore = createDappSessionStore({
    chains: dappChains,
    clock,
    events,
    getAccountModel,
    logger,
    registry,
    updateAccountModel,
  })

  return {
    accounts: createAccountsService({
      clock,
      crypto,
      events,
      keyManager,
      purgeAccount: async accountGroupId => {
        await Promise.all([
          portfolio.purgeAccount(accountGroupId),
          lightning.purgeAccount(accountGroupId),
          ...familyModules.map(({ purgeAccount }) => purgeAccount?.(accountGroupId)),
        ])
      },
    }),
    chains,
    confirmations: confirmationQueue.confirmations,
    dappSessions: createDappSessions({ chains: dappChains, registry, sessions: dappSessionStore }),
    dapps: createDappProvider({
      chains: dappChains,
      clock,
      confirm: confirmationQueue.confirm,
      registry,
      sessions: dappSessionStore,
      waitForUnlock: confirmationQueue.waitForUnlock,
    }),
    events,
    lightning: lightning.service,
    pendingTransfers: createSessionPendingTransfersStore(),
    portfolio: {
      get: portfolio.get,
      refresh: portfolio.refresh,
      refreshIfStale: portfolio.refreshIfStale,
    },
    session,
    wallet: {
      activity: wallet.activity,
      estimateMaxSend: wallet.estimateMaxSend,
      heldTransactions: wallet.heldTransactions,
      inspectTransfer: wallet.inspectTransfer,
      parsePaymentInput: wallet.parsePaymentInput,
      receiveAddress: wallet.receiveAddress,
      sendTransfer: wallet.sendTransfer,
    },
  }
}
