import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcError,
  WalletRpcResourceUnavailableError,
} from '../wallet-rpc/errors'
import type { SendTransferStage } from './types'

/**
 * Runs one step of a family's send: what it rejects with is a `WalletRpcError` whose
 * `data.stage` names the step (`ChainFamilyWallet.sendTransfer`).
 */
export async function atSendStage<T>(stage: SendTransferStage, step: () => Promise<T>): Promise<T> {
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
