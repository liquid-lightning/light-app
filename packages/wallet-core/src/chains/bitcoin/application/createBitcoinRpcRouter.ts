import type { Logger } from '../../../ports'
import {
  createWalletMethodRegistry,
  type WalletMethodRegistry,
} from '../../../wallet-methods/createWalletMethodRegistry'
import type { BitcoinRpcMethodContext, BitcoinWalletRpcContext } from './BitcoinRpcContext'
import { getBitcoinAccountAddresses } from './methods/getAccountAddresses'
import { sendBitcoinTransfer } from './methods/sendTransfer'
import { signBitcoinMessage } from './methods/signMessage'
import { signBitcoinPsbt } from './methods/signPsbt'

export type BitcoinRpcRouter = WalletMethodRegistry<BitcoinWalletRpcContext>

/** The WalletConnect `bip122` methods, run with the family's accounts and transfers. */
export function createBitcoinRpcRouter({
  logger,
  ...family
}: Omit<BitcoinRpcMethodContext, keyof BitcoinWalletRpcContext> & {
  logger: Logger
}): BitcoinRpcRouter {
  return createWalletMethodRegistry<BitcoinWalletRpcContext, BitcoinRpcMethodContext>(
    [getBitcoinAccountAddresses, sendBitcoinTransfer, signBitcoinMessage, signBitcoinPsbt],
    context => ({ ...context, ...family }),
    logger,
  )
}
