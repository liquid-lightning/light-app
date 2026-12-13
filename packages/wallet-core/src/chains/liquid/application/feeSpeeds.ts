import { createEsploraFeeRateReader, type ReadFeeRate } from '@repo/tx-manifest'

import type { Http } from '../../../ports'
import type { LiquidChainRecord } from '../chains/LiquidChainRecord'
import type { LiquidTransferQuote, ParsedLiquidSendTransferParams } from '../domain/LiquidRpc'
import type { LiquidWalletAccount, LiquidWalletBackend } from './backends/LiquidWalletBackend'

/** The fee speeds every transfer is quoted at, slowest first, in blocks to confirmation. */
export const LIQUID_FEE_TARGET_BLOCKS = [60, 10, 1] as const
/** The speed a transfer goes at unless another is chosen. */
export const LIQUID_DEFAULT_TARGET_BLOCKS = 1
export const DEFAULT_FEE_RATE_SATS_PER_KVB = 100

export type SpeedRate = { feeRateSatsPerKvb: number; targetBlocks: number }

export type SpeedQuote = LiquidTransferQuote & { targetBlocks: number }

/** What a method needs to read fee rates: the router puts it in every method's context. */
export type LiquidFeeRateContext = { http: Http }

/** The chain backend's Esplora fee estimates, fetched through the `Http` port. */
export function liquidFeeRateReader(chain: LiquidChainRecord, http: Http): ReadFeeRate {
  return createEsploraFeeRateReader(chain.settings.backend, http.fetch)
}

export function readSpeedRates(readFeeRate: ReadFeeRate): Promise<SpeedRate[]> {
  return Promise.all(
    LIQUID_FEE_TARGET_BLOCKS.map(async targetBlocks => ({
      feeRateSatsPerKvb: await readFeeRate(targetBlocks).catch(() => DEFAULT_FEE_RATE_SATS_PER_KVB),
      targetBlocks,
    })),
  )
}

export function quoteTransferSpeeds(
  walletBackend: LiquidWalletBackend,
  account: LiquidWalletAccount,
  params: ParsedLiquidSendTransferParams,
  rawAssetId: string,
  rates: SpeedRate[],
): Promise<SpeedQuote[]> {
  return Promise.all(
    rates.map(async ({ feeRateSatsPerKvb, targetBlocks }) => ({
      ...(await walletBackend.quoteTransfer(account, params, rawAssetId, feeRateSatsPerKvb)),
      targetBlocks,
    })),
  )
}

export function chosenTargetBlocks(choice: unknown): number {
  const targetBlocks =
    typeof choice === 'object' && choice !== null
      ? (choice as { targetBlocks?: unknown }).targetBlocks
      : undefined

  return typeof targetBlocks === 'number' &&
    (LIQUID_FEE_TARGET_BLOCKS as readonly number[]).includes(targetBlocks)
    ? targetBlocks
    : LIQUID_DEFAULT_TARGET_BLOCKS
}
