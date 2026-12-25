import { toCaip10AccountId } from '@repo/wallet-rpc'

import type { Http, WalletNative } from '../../ports'
import { createKeyedSerialQueue } from '../../shared/keyedSerialQueue'
import { atSendStage } from '../../wallet/sendStage'
import { createLwkNetwork } from './adapters/lwk/createLwkNetwork'
import type { LiquidScanClient } from './adapters/lwk/scan/createInlineScanClient'
import type { AssetMetadataResolver } from './adapters/lwk/wallet/resolveAssetMetadata'
import type { LiquidWalletBackend } from './application/backends/LiquidWalletBackend'
import { liquidDappAccountAddress } from './application/dappAccountScope'
import { liquidFeeRateReader, quoteTransferSpeeds, readSpeedRates } from './application/feeSpeeds'
import type { LiquidChainRecord } from './chains/LiquidChainRecord'
import type { LiquidAccountRuntime } from './contract'
import { LIQUID_NATIVE_ASSET } from './domain/LiquidAsset'

const ACTIVITY_PAGE_SIZE = 25

export type LiquidAccountRuntimeDependencies = {
  http: Http
  lwk: WalletNative
  metadataResolver: AssetMetadataResolver
  scanClient: LiquidScanClient
  walletBackend: LiquidWalletBackend
}

/** One wallet per chain and descriptor. */
function walletKey({ chain, descriptor }: { chain: LiquidChainRecord; descriptor: string }) {
  return `${chain.id}:${descriptor}`
}

export function createLiquidAccountRuntime({
  http,
  lwk,
  metadataResolver,
  scanClient,
  walletBackend,
}: LiquidAccountRuntimeDependencies): LiquidAccountRuntime {
  // A native wallet refuses an update while async work on it is pending (LwkError.WolletBusy),
  // so the work that scans, builds or applies for one wallet runs one operation at a time.
  const perWallet = createKeyedSerialQueue()

  return {
    async assetDecimals(chain, rawAssetId) {
      const network = createLwkNetwork(lwk, chain)

      if (rawAssetId === network.policyAsset().toString()) return LIQUID_NATIVE_ASSET.decimals

      const metadata = await metadataResolver.resolveIssuedAssetMetadata(network, [rawAssetId])

      return metadata.get(rawAssetId)?.decimals ?? 0
    },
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
    async getTxids(input) {
      const { descriptor } = await walletBackend.resolveAccount(input)

      return scanClient.readTxids({ chain: input.chain, descriptor })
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
    async scanPortfolio(input) {
      const account = await walletBackend.resolveAccount(input)

      return perWallet.run(walletKey(account), () =>
        scanClient.scanAndRead({ chain: input.chain, descriptor: account.descriptor }),
      )
    },
    async rebroadcastTransfer(input, hex) {
      return atSendStage('broadcast', async () => {
        const account = await walletBackend.resolveAccount(input)

        return { txid: await walletBackend.broadcastTransfer(account, hex) }
      })
    },
    async sendTransfer(input, transfer, onSigned) {
      const account = await atSendStage('build', () => walletBackend.resolveAccount(input))
      const rawAssetId = transfer.rawAssetId ?? account.rawPolicyAssetId

      return perWallet.run(walletKey(account), async () => {
        const unsigned = await atSendStage('build', async () => {
          await walletBackend.syncAccount(account)

          return walletBackend.buildTransfer(account, transfer, rawAssetId, transfer.fee)
        })
        const signed = await atSendStage('sign', () =>
          walletBackend.signTransfer(account, unsigned),
        )

        await onSigned(signed)

        return atSendStage('broadcast', async () => ({
          txid: await walletBackend.broadcastTransfer(account, signed.hex),
        }))
      })
    },
  }
}
