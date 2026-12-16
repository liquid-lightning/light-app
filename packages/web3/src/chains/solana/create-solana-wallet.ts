import {
  createSolanaRpc,
  signature as toSignature,
  type Commitment,
  type Rpc,
  type Signature,
  type SolanaRpcApi,
} from '@solana/kit'
import { delay } from 'es-toolkit'

import { createWallet } from '../../wallet/create-wallet'
import { NetworkNotConfiguredError } from '../../wallet/errors'
import type { WalletConnector } from '../../wallet/types'
import { SolanaTransactionFailedError } from './errors'
import type { SolanaNetwork, SolanaSigner, SolanaWallet } from './types'

const COMMITMENT_ORDER: readonly Commitment[] = ['processed', 'confirmed', 'finalized']
const STATUS_POLL_INTERVAL_MS = 1_000
const DEFAULT_CONFIRMATION_TIMEOUT_MS = 90_000

/** Solana chain logic over any set of connectors; the first one is the default. */
export function createSolanaWallet({
  connectors,
  networks,
}: {
  connectors: readonly [WalletConnector<SolanaSigner>, ...WalletConnector<SolanaSigner>[]]
  /** Networks RPC clients are created for; the first is the fallback. */
  networks: readonly [SolanaNetwork, ...SolanaNetwork[]]
}): SolanaWallet {
  const wallet = createWallet({ namespace: 'solana', connectors })
  const rpcByUrl = new Map<string, Rpc<SolanaRpcApi>>()

  const getRpc = () => {
    const id = wallet.getSnapshot().chainId ?? networks[0].id
    const url = networks.find(network => network.id === id)?.rpcUrls.default.http[0]
    if (!url) throw new NetworkNotConfiguredError(id)

    let rpc = rpcByUrl.get(url)
    if (!rpc) {
      rpc = createSolanaRpc(url)
      rpcByUrl.set(url, rpc)
    }
    return rpc
  }

  const waitForCommitment = async (
    signature: Signature,
    commitment: Commitment,
    signal: AbortSignal,
  ) => {
    const rpc = getRpc()
    const target = COMMITMENT_ORDER.indexOf(commitment)

    for (;;) {
      const {
        value: [status],
      } = await rpc.getSignatureStatuses([signature]).send({ abortSignal: signal })

      if (status?.err) {
        throw new SolanaTransactionFailedError(signature, status.err)
      }
      if (
        status?.confirmationStatus &&
        COMMITMENT_ORDER.indexOf(status.confirmationStatus) >= target
      ) {
        return
      }
      await delay(STATUS_POLL_INTERVAL_MS, { signal })
    }
  }

  return {
    ...wallet,
    getRpc,
    signMessage: async message => (await wallet.getSigner()).signMessage(message),
    sendTransaction: async (transaction, options = {}) => {
      const signer = await wallet.getSigner()
      const signature = toSignature(await signer.signAndSendTransaction(transaction))
      await options.onSent?.(signature)

      const timeout = AbortSignal.timeout(options.timeoutMs ?? DEFAULT_CONFIRMATION_TIMEOUT_MS)
      await waitForCommitment(
        signature,
        options.commitment ?? 'confirmed',
        options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
      )
      return signature
    },
  }
}
