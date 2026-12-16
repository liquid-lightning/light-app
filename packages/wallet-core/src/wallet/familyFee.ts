import type { ChainFamily } from '../chains/families'
import { WALLET_RPC_ERROR_REASONS, WalletRpcInvalidParamsError } from '../wallet-rpc/errors'
import type { TransferFee } from './types'

/** `fee` for a chain of `family`: a fee quoted on another family's chain is refused. */
export function familyFeeOf<F extends ChainFamily>(
  family: F,
  fee: TransferFee | undefined,
): TransferFee<F> | undefined {
  if (fee === undefined) return undefined

  if (fee.family !== family) {
    throw new WalletRpcInvalidParamsError(
      "The fee was quoted on another family's chain.",
      { family, feeFamily: fee.family },
      WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
    )
  }

  // Of `family`, as just checked.
  return fee as TransferFee<F>
}
