import type { AccountRegistry } from '../../accounts/account-registry/AccountRegistry'
import type { KeyManagerStore } from '../../key-manager/storage/keyManagerStore'
import type { Clock, Http, Logger, WalletNative } from '../../ports'
import type { TransactionLabels } from '../../wallet/transactionLabels'
import type { PortfolioData, WalletScope } from '../../wallet/types'
import type { ChainFamilyModule } from '../ChainFamilyModule'
import { liquidDescriptorWalletAccountAdapter } from './accounts/descriptor-wallet/liquidDescriptorWalletAccountAdapter'
import { createLwkWalletBackend } from './adapters/lwk/createLwkWalletBackend'
import { createLwkLiquidIdentityBackend } from './adapters/lwk/identity/createLwkLiquidIdentityBackend'
import { createInlineScanClient } from './adapters/lwk/scan/createInlineScanClient'
import { createAssetMetadataResolver } from './adapters/lwk/wallet/resolveAssetMetadata'
import { createLiquidSentTransactions } from './adapters/lwk/wallet/sentTransactions'
import { processCtDependencies } from './adapters/processCtDependencies'
import { createLiquidRpcRouter } from './application/createLiquidRpcRouter'
import { createProcessLiquidConfidentialTransaction } from './application/methods/processConfidentialTransaction'
import { createBuiltInLiquidChains } from './chains/createBuiltInLiquidChains'
import { createLiquidChainIdentifier } from './chains/createLiquidChainIdentifier'
import { LIQUID_FAMILY, liquidChainSettingsSchema } from './chains/LiquidChainRecord'
import { createLiquidAccountRuntime } from './createLiquidAccountRuntime'
import { createLiquidFamilyDapps } from './createLiquidFamilyDapps'
import { createLiquidLightningAdapter } from './lightning/createLiquidLightningAdapter'
import { createLiquidAccounts } from './services/accounts'
import { createLiquidWallet } from './services/wallet'

export type LiquidFamilyDependencies = {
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
  lwk: WalletNative
  /** An account's coins on a chain moved: its balance is to be read again. */
  outdateBalance: (scope: WalletScope) => void
  /** The last scanned portfolio of an account on a chain, for dapp reads. */
  readPortfolioSnapshot: (scope: WalletScope) => Promise<{ data: PortfolioData } | null>
}

/** The Liquid family: its networks, its wallet flows on LWK, its dapps and its Lightning. */
export function createLiquidFamily({
  accountRegistry,
  clock,
  http,
  keyManager,
  labels,
  logger,
  lwk,
  outdateBalance,
  readPortfolioSnapshot,
}: LiquidFamilyDependencies): ChainFamilyModule<typeof LIQUID_FAMILY> {
  const builtInChains = createBuiltInLiquidChains()
  const sentTransactions = createLiquidSentTransactions({
    clock,
    http,
    logger,
    outdateBalance,
    recordLabel: labels.record,
  })
  const metadataResolver = createAssetMetadataResolver({ http, logger, lwk })
  const scanClient = createInlineScanClient({
    clock,
    logger,
    lwk,
    metadataResolver,
    sentTransactions,
  })
  const walletBackend = createLwkWalletBackend({
    accountRegistry,
    logger,
    lwk,
    scanClient,
    sentTransactions,
  })
  const walletRpcDispatcher = createLiquidRpcRouter({
    additionalMethods: [
      createProcessLiquidConfidentialTransaction(
        processCtDependencies({ http, lwk, sentTransactions }),
      ),
    ],
    http,
    identityBackend: createLwkLiquidIdentityBackend({ lwk }),
    logger,
    walletBackend,
  })
  const runtime = createLiquidAccountRuntime({
    http,
    lwk,
    metadataResolver,
    scanClient,
    walletBackend,
  })
  const accounts = createLiquidAccounts({ keyManager, runtime })

  return {
    accountType: liquidDescriptorWalletAccountAdapter,
    builtInChains,
    chainSettingsSchema: liquidChainSettingsSchema,
    dapps: createLiquidFamilyDapps({
      accounts,
      keyManager,
      readPortfolioSnapshot,
      walletRpcDispatcher,
    }),
    family: LIQUID_FAMILY,
    identifyChain: createLiquidChainIdentifier({ http, lwk }),
    lightning: createLiquidLightningAdapter({ accounts, labels, lwk, runtime }),
    wallet: createLiquidWallet({ accounts, runtime, sentTransactions }),
  }
}
