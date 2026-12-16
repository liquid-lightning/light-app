import { toCaip10AccountId } from '@repo/wallet-rpc'

import type { SendTransferStage } from '../../accounts/types'
import type { Clock, CryptoPort, Http, WalletNative, Logger } from '../../ports'
import { createKeyedSerialQueue } from '../../shared/keyedSerialQueue'
import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcError,
  WalletRpcResourceUnavailableError,
} from '../../wallet-rpc/errors'
import { createLiquidAccountRegistry } from './accounts/createLiquidAccountRegistry'
import { createLwkWalletBackend } from './adapters/lwk/createLwkWalletBackend'
import { createLwkLiquidIdentityBackend } from './adapters/lwk/identity/createLwkLiquidIdentityBackend'
import { createInlineScanClient } from './adapters/lwk/scan/createInlineScanClient'
import type { SentTransactions } from './adapters/lwk/wallet/sentTransactions'
import { processCtDependencies } from './adapters/processCtDependencies'
import { createLiquidRpcRouter } from './application/createLiquidRpcRouter'
import { liquidDappAccountAddress } from './application/dappAccountScope'
import { liquidFeeRateReader, quoteTransferSpeeds, readSpeedRates } from './application/feeSpeeds'
import { createProcessLiquidConfidentialTransaction } from './application/methods/processConfidentialTransaction'
import { createLiquidChainIdentifier } from './chains/createLiquidChainIdentifier'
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
  lwk: WalletNative
  /** Shared with the services that list and release held transactions. */
  sentTransactions: SentTransactions
}

/** Runs one step of a send: what it rejects with is a `WalletRpcError` naming the step. */
async function atStage<T>(stage: SendTransferStage, step: () => Promise<T>): Promise<T> {
  try {
    return await step()
  } catch (error) {
    if (error instanceof WalletRpcError) {
      // Made for this send, so tagging it in place keeps its class (a refusal stays one).
      error.data.stage = stage

      throw error
    }

    const failure = new WalletRpcResourceUnavailableError(
      'Could not send the transfer.',
      { stage },
      WALLET_RPC_ERROR_REASONS.WALLET_TRANSFER_FAILED,
    )

    failure.cause = error

    throw failure
  }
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
      async parseAddress(input, value) {
        return walletBackend.parseAddress(await walletBackend.resolveAccount(input), value)
      },
      async resolveDappAccountId(input) {
        const account = await walletBackend.resolveAccount(input)

        return toCaip10AccountId(input.chain.id, liquidDappAccountAddress(walletBackend, account))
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
      async rebroadcastTransfer(input, hex) {
        return atStage('broadcast', async () => {
          const account = await walletBackend.resolveAccount(input)

          return { txid: await walletBackend.broadcastTransfer(account, hex) }
        })
      },
      async sendTransfer(input, transfer, onSigned) {
        const account = await atStage('build', () => walletBackend.resolveAccount(input))
        const rawAssetId = transfer.rawAssetId ?? account.rawPolicyAssetId

        return perWallet.run(walletKey(account), async () => {
          const unsigned = await atStage('build', async () => {
            await walletBackend.syncAccount(account)

            return walletBackend.buildTransfer(account, transfer, rawAssetId, transfer.fee)
          })
          const signed = await atStage('sign', () => walletBackend.signTransfer(account, unsigned))

          onSigned(signed)

          return atStage('broadcast', async () => ({
            txid: await walletBackend.broadcastTransfer(account, signed.hex),
          }))
        })
      },
    },
    chains,
    id: LIQUID_CHAIN_GROUP_ID,
    identifyChain: createLiquidChainIdentifier(http),
    walletRpcDispatcher,
  }
}
