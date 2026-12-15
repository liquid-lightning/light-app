import { createAccountRegistry } from './accounts/account-registry'
import type { AccountModelState } from './accounts/account-registry/model/account-model'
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
import { createLiquidChainGroupDapps } from './chains/liquid/createLiquidChainGroupDapps'
import { createLiquidChainGroupLightning } from './chains/liquid/lightning/createLiquidChainGroupLightning'
import { createLiquidAccounts } from './chains/liquid/services/accounts'
import {
  createLiquidPortfolio,
  type LiquidPortfolioService,
} from './chains/liquid/services/portfolio'
import {
  createLiquidKeyedSend,
  createLiquidWallet,
  type LiquidWallet,
} from './chains/liquid/services/wallet'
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
import type { LightningSetup } from './lightning/contract'
import { createLightningService, type LightningService } from './lightning/createLightningService'
import { createLightningNodeRecords, createLightningNodesStore } from './lightning/nodeRecords'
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
  /**
   * Where Lightning runs per chain (`createEmberEndpoint`), and the provider. Absent: only chains
   * naming their own service (`settings.lightning`) offer Lightning; the others answer
   * `no-service-for-chain`.
   */
  lightning?: LightningSetup
  /** Unencrypted settings and the encrypted vault records (MMKV in the app). */
  kv: KeyValueStore
  logger: Logger
  /** The `@repo/liquid-native` module. */
  lwk: LiquidNative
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
   * Lightning per (account, chain), on chains whose group offers it. Connections close on lock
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
  lwk,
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
    chains: createBuiltInLiquidChains(),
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

  session.onUnlocked(() => events.emit('accountsChanged', { cause: 'unlock' }))
  session.onLocked(() => events.emit('accountsChanged', { cause: 'lock' }))

  const confirmationQueue = createConfirmationQueue({
    crypto,
    isUnlocked: () => keyManager.getCachedState() !== null,
    session,
  })
  const registry = createAccountRegistry({ clock, crypto })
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
  const chains = createChainsService({ chainGroups: [chainGroup], chainStore, events })
  const keyedSend = createLiquidKeyedSend({ chainGroup, onLocked: session.onLocked })
  const lightning = createLightningService({
    chainGroups: [
      {
        ...chainGroup,
        lightning: createLiquidChainGroupLightning({
          endpoints: {},
          ...lightningSetup,
          accounts: liquidAccounts,
          chainGroup,
          keyedSend,
          labels,
          lwk,
        }),
      },
    ],
    clock,
    crypto,
    events,
    listChains: async () => (await chains.getState()).chains,
    logger,
    onLocked: session.onLocked,
    records: createLightningNodeRecords(createLightningNodesStore(vault.storage)),
  })
  const dappChains = createDappChains({
    chainGroups: [
      {
        ...chainGroup,
        dapps: createLiquidChainGroupDapps({
          accounts: liquidAccounts,
          chainGroup,
          chainStore,
          keyManager,
          portfolio,
        }),
      },
    ],
    listChains: async () => (await chains.getState()).chains,
  })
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
          portfolio.purgeAccountPortfolio(accountGroupId),
          lightning.purgeAccount(accountGroupId),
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
    liquid: {
      portfolio,
      wallet: createLiquidWallet({
        accounts: liquidAccounts,
        chainGroup,
        keyedSend,
        labels,
        sentTransactions,
      }),
    },
    pendingTransfers: createSessionPendingTransfersStore(),
    session,
  }
}
