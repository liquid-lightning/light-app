import type { Clock, CryptoPort, Http, LiquidNative, Logger } from '../../ports'
import { createKeyedSerialQueue } from '../../shared/keyedSerialQueue'
import { createLiquidAccountRegistry } from './accounts/createLiquidAccountRegistry'
import { createLwkWalletBackend } from './adapters/lwk/createLwkWalletBackend'
import { createLwkLiquidIdentityBackend } from './adapters/lwk/identity/createLwkLiquidIdentityBackend'
import { createInlineScanClient } from './adapters/lwk/scan/createInlineScanClient'
import type { SentTransactions } from './adapters/lwk/wallet/sentTransactions'
import { createLiquidRpcRouter } from './application/createLiquidRpcRouter'
import { liquidFeeRateReader, quoteTransferSpeeds, readSpeedRates } from './application/feeSpeeds'
import { LIQUID_CHAIN_GROUP_ID, type LiquidChainRecord } from './chains/LiquidChainRecord'
import type { LiquidChainGroup } from './contract'

const ACTIVITY_PAGE_SIZE = 25

export type LiquidChainGroupDependencies = {
  /** The built-in chains (`createBuiltInLiquidChains`), the same list chain resolution uses. */
  chains: readonly LiquidChainRecord[]
  clock: Clock
  crypto: CryptoPort
  http: Http
  logger: Logger
  lwk: LiquidNative
  /** Shared with the services that list and release held transactions. */
  sentTransactions: SentTransactions
}

/** One wallet per chain and descriptor. */
function walletKey({ chain, descriptor }: { chain: LiquidChainRecord; descriptor: string }) {
  return `${chain.id}:${descriptor}`
}

export function createLiquidChainGroup({
  chains,
  clock,
  crypto,
  http,
  logger,
  lwk,
  sentTransactions,
}: LiquidChainGroupDependencies): LiquidChainGroup {
  const scanClient = createInlineScanClient({ clock, http, logger, lwk })
  const walletBackend = createLwkWalletBackend({
    liquidAccountRegistry: createLiquidAccountRegistry({ clock, crypto }),
    logger,
    lwk,
    scanClient,
    sentTransactions,
  })
  const walletRpcDispatcher = createLiquidRpcRouter({
    http,
    identityBackend: createLwkLiquidIdentityBackend({ lwk }),
    logger,
    walletBackend,
  })
  // A native wallet refuses an update while async work on it is pending (LwkError.WolletBusy),
  // so the work that scans, builds or applies for one wallet runs one operation at a time.
  const perWallet = createKeyedSerialQueue()

  return {
    accountRuntime: {
      async estimateMaxSend(input, estimate) {
        const account = await walletBackend.resolveAccount(input)
        const rawAssetId = estimate.rawAssetId ?? account.rawPolicyAssetId

        return perWallet.run(walletKey(account), async () => {
          await walletBackend.syncAccount(account)

          return walletBackend.estimateMaxSend(account, estimate, rawAssetId)
        })
      },
      async getActivity(input, rawAssetId, cursor) {
        const account = await walletBackend.resolveAccount(input)

        return scanClient.readActivity({
          chain: input.chain,
          cursor,
          descriptor: account.descriptor,
          limit: ACTIVITY_PAGE_SIZE,
          rawAssetId,
        })
      },
      async getReceiveAddress(input) {
        const account = await walletBackend.resolveAccount(input)

        return {
          ...walletBackend.getReceiveAddress(account),
          explicit: walletBackend.getSigningAddress(account).explicit,
        }
      },
      async inspectTransfer(input, transfer) {
        const account = await walletBackend.resolveAccount(input)
        const rawAssetId = transfer.rawAssetId ?? account.rawPolicyAssetId
        const review = await walletBackend.inspectTransfer(account, transfer, rawAssetId)
        const rates = readSpeedRates(liquidFeeRateReader(input.chain, http))

        const quotes = await perWallet.run(walletKey(account), async () => {
          await walletBackend.syncAccount(account)

          return quoteTransferSpeeds(walletBackend, account, transfer, rawAssetId, await rates)
        })

        return { ...review, quotes }
      },
      async resolveAccountIdentifier(input) {
        const account = await walletBackend.resolveAccount(input)

        return account.accountIdentifier
      },
      async resolveScanTarget(input) {
        const account = await walletBackend.resolveAccount(input)

        return { chain: input.chain, descriptor: account.descriptor }
      },
      async scanPortfolio(target) {
        const snapshot = await perWallet.run(walletKey(target), () =>
          scanClient.scanAndRead({ chain: target.chain, descriptor: target.descriptor }),
        )

        return { assets: snapshot.assets, utxos: snapshot.utxos }
      },
      async sendTransfer(input, transfer) {
        const account = await walletBackend.resolveAccount(input)
        const rawAssetId = transfer.rawAssetId ?? account.rawPolicyAssetId

        return perWallet.run(walletKey(account), async () => {
          await walletBackend.syncAccount(account)

          return walletBackend.sendTransfer(account, transfer, rawAssetId, transfer.fee)
        })
      },
    },
    chains,
    id: LIQUID_CHAIN_GROUP_ID,
    walletRpcDispatcher,
  }
}
