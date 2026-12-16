import type { BitcoinConnector } from '@reown/appkit-adapter-bitcoin'

import type { Wallet } from '../../wallet/types'

/** What every Bitcoin connector provides; the common wallet signing surface. */
export type BitcoinSigner = Pick<
  BitcoinConnector,
  'getAccountAddresses' | 'signMessage' | 'sendTransfer' | 'signPSBT'
>

export type BitcoinWallet = Wallet<BitcoinSigner> & {
  getAccountAddresses: () => Promise<BitcoinConnector.AccountAddress[]>
  /** Signs with the connected address. */
  signMessage: (
    message: string,
    options?: { protocol?: BitcoinConnector.SignMessageParams['protocol'] },
  ) => Promise<string>
  /** Sends `amount` satoshis and resolves with the transaction id. */
  sendTransfer: (params: { recipient: string; amount: bigint }) => Promise<string>
  signPSBT: (params: BitcoinConnector.SignPSBTParams) => Promise<BitcoinConnector.SignPSBTResponse>
}
