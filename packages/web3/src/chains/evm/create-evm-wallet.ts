import { createPublicClient, http, type Chain, type PublicClient } from 'viem'

import { createWallet } from '../../wallet/create-wallet'
import { NetworkNotConfiguredError } from '../../wallet/errors'
import type { WalletConnector } from '../../wallet/types'
import { EvmTransactionRevertedError } from './errors'
import type { EvmSigner, EvmWallet } from './types'

/** EVM chain logic over any set of connectors; the first one is the default. */
export function createEvmWallet({
  connectors,
  networks,
}: {
  connectors: readonly [WalletConnector<EvmSigner>, ...WalletConnector<EvmSigner>[]]
  /** Networks read clients are created for; the first is the fallback. */
  networks: readonly [Chain, ...Chain[]]
}): EvmWallet {
  const wallet = createWallet({ namespace: 'eip155', connectors })
  const publicClients = new Map<number, PublicClient>()

  const getPublicClient = (chainId?: number) => {
    const { chainId: connectedChainId } = wallet.getSnapshot()
    const id =
      chainId ??
      (typeof connectedChainId === 'number' ? connectedChainId : undefined) ??
      networks[0].id

    const chain = networks.find(network => network.id === id)
    if (!chain) throw new NetworkNotConfiguredError(id)

    let client = publicClients.get(id)
    if (!client) {
      client = createPublicClient({ chain, transport: http() })
      publicClients.set(id, client)
    }
    return client
  }

  const waitForReceipt: EvmWallet['waitForReceipt'] = async (hash, { chainId } = {}) => {
    const receipt = await getPublicClient(chainId).waitForTransactionReceipt({
      hash,
    })
    if (receipt.status === 'reverted') {
      throw new EvmTransactionRevertedError(receipt)
    }
    return receipt
  }

  return {
    ...wallet,
    getPublicClient,
    sendTransaction: async (request, options = {}) => {
      const signer = await wallet.getSigner()
      const hash = await signer.sendTransaction(request)
      await options.onSent?.(hash)
      return waitForReceipt(hash, { chainId: signer.chain.id })
    },
    waitForReceipt,
  }
}
