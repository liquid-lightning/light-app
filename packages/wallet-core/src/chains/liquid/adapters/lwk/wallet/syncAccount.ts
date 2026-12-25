import type { Logger } from '../../../../../ports'
import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcResourceUnavailableError,
} from '../../../../../wallet-rpc/errors'
import type { LiquidWalletAccount } from '../../../application/backends/LiquidWalletBackend'
import type { LiquidScanClient } from '../scan/createInlineScanClient'
import { getLwkImplementation } from './getLwkImplementation'
import type { LiquidSentTransactions } from './sentTransactions'

export type ScanAccountDependencies = {
  logger: Logger
  scanClient: LiquidScanClient
  sentTransactions: Pick<LiquidSentTransactions, 'applyTo'>
}

export async function scanAccount(
  { logger, scanClient, sentTransactions }: ScanAccountDependencies,
  account: LiquidWalletAccount,
): Promise<void> {
  try {
    const { update } = await scanClient.scan({
      chain: account.chain,
      descriptor: account.descriptor,
    })

    const { lwk, wollet } = getLwkImplementation(account)

    if (update) wollet.applyUpdate(update)

    sentTransactions.applyTo({ descriptor: account.descriptor, lwk, wollet })
  } catch (error) {
    logger.error('[liquid] Failed to sync the Liquid account', error)

    throw new WalletRpcResourceUnavailableError(
      'Could not sync the Liquid wallet through the configured LWK blockchain backend.',
      undefined,
      WALLET_RPC_ERROR_REASONS.WALLET_SYNC_FAILED,
    )
  }
}
