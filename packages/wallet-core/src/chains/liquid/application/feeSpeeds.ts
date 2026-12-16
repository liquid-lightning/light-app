import { createEsploraFeeRateReader, type ReadFeeRate } from '@repo/tx-manifest'

import type { Http } from '../../../ports'
import { FEE_SPEEDS, type FeeSpeedBlocks, type SpeedRate } from '../../../wallet/feeSpeeds'
import type { LiquidChainRecord } from '../chains/LiquidChainRecord'
import type { LiquidTransferQuote, ParsedLiquidSendTransferParams } from '../domain/LiquidRpc'
import type { LiquidWalletAccount, LiquidWalletBackend } from './backends/LiquidWalletBackend'

/** Each fee speed on Liquid, in blocks to confirmation (a block a minute). */
export const LIQUID_FEE_SPEED_BLOCKS = {
  slow: 60,
  normal: 10,
  fast: 1,
} as const satisfies FeeSpeedBlocks

/** The rate a speed gets when the backend gives no estimate for it. */
export const DEFAULT_FEE_RATE_SAT_PER_KVB = 100

/** A transfer quoted at one speed. */
export type SpeedQuote = LiquidTransferQuote & SpeedRate

/** What a method needs to read fee rates: the router puts it in every method's context. */
export type LiquidFeeRateContext = { http: Http }

/** The chain backend's Esplora fee estimates, fetched through the `Http` port. */
export function liquidFeeRateReader(chain: LiquidChainRecord, http: Http): ReadFeeRate {
  return createEsploraFeeRateReader(chain.settings.backend, http.fetch)
}

/** The rate each speed is offered at, slowest first, from the backend's estimate of its blocks. */
export function readSpeedRates(readFeeRate: ReadFeeRate): Promise<SpeedRate[]> {
  return Promise.all(
    FEE_SPEEDS.map(async speed => {
      const targetBlocks = LIQUID_FEE_SPEED_BLOCKS[speed]

      return {
        feeRateSatPerKvb: await readFeeRate(targetBlocks).catch(() => DEFAULT_FEE_RATE_SAT_PER_KVB),
        speed,
        targetBlocks,
      }
    }),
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
    rates.map(async ({ feeRateSatPerKvb, speed, targetBlocks }) => ({
      ...(await walletBackend.quoteTransfer(account, params, rawAssetId, feeRateSatPerKvb)),
      speed,
      targetBlocks,
    })),
  )
}
