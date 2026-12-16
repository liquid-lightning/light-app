import { createWallet } from '../../wallet/create-wallet'
import type { WalletConnector } from '../../wallet/types'
import type { BitcoinSigner, BitcoinWallet } from './types'

/** Bitcoin chain logic over any set of connectors; the first one is the default. */
export function createBitcoinWallet({
  connectors,
}: {
  connectors: readonly [WalletConnector<BitcoinSigner>, ...WalletConnector<BitcoinSigner>[]]
}): BitcoinWallet {
  const wallet = createWallet({ namespace: 'bip122', connectors })

  return {
    ...wallet,
    getAccountAddresses: async () => (await wallet.getSigner()).getAccountAddresses(),
    signMessage: async (message, options = {}) => {
      const { address } = wallet.requireConnected()
      return (await wallet.getSigner()).signMessage({
        message,
        address,
        protocol: options.protocol,
      })
    },
    sendTransfer: async ({ recipient, amount }) =>
      (await wallet.getSigner()).sendTransfer({
        recipient,
        amount: amount.toString(),
      }),
    signPSBT: async params => (await wallet.getSigner()).signPSBT(params),
  }
}
