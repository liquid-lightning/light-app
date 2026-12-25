import type { UpdateLike } from '@repo/wallet-native'

import type {
  LiquidActivityPage,
  LiquidAssetBalance,
} from '../../../application/backends/LiquidWalletBackend'
import type { LiquidChainRecord } from '../../../chains/LiquidChainRecord'
import { createLiquidScanCore, type LiquidScanCoreDependencies } from './liquidScanCore'

export type ScanInput = { chain: LiquidChainRecord; descriptor: string }
/** The update a fresh scan found, applied by the caller to its own wallet of the same descriptor. */
export type ScanResult = { update: UpdateLike | null }

export type ReadActivityInput = ScanInput & {
  cursor: string | null
  limit: number
  rawAssetId: string | null
}

/** Chain scans and the activity of scanned wallets. The async LWK calls run off the JS thread. */
export type LiquidScanClient = {
  readActivity: (input: ReadActivityInput) => Promise<LiquidActivityPage>
  /** Every transaction of the scanned wallet; none until its first scan. */
  readTxids: (input: ScanInput) => ReadonlySet<string>
  scan: (input: ScanInput) => Promise<ScanResult>
  scanAndRead: (input: ScanInput) => Promise<LiquidAssetBalance[]>
}

/** An in-process scan client with its own wallet cache; one per wallet core. */
export function createInlineScanClient(deps: LiquidScanCoreDependencies): LiquidScanClient {
  const core = createLiquidScanCore(deps)
  let seq = 0

  return {
    async readActivity(input) {
      return core.readActivity({ ...input, id: (seq += 1) })
    },
    readTxids: input => core.readTxids(input),
    async scan(input) {
      return { update: await core.scanFresh({ ...input, id: (seq += 1) }) }
    },
    async scanAndRead(input) {
      return core.scanAndRead({ ...input, id: (seq += 1) })
    },
  }
}
