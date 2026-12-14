import { WalletKit } from '@reown/walletkit'
import { captureTraceOrigin } from '@repo/logger'
import {
  createWalletConnectTransport,
  type WalletConnectTransport,
} from '@repo/walletconnect-transport'
import { Core } from '@walletconnect/core'
import { AppState } from 'react-native'

import { Config } from '@/config'
import { logger } from '@/core/logging'
import { walletCore } from '@/core/wallet'

const log = logger.child({ module: 'walletconnect' })

/**
 * Where the WalletConnect process stands. Without a project id and a wallet
 * URL it never starts (`unconfigured`); a failed start stays `failed` until
 * the app restarts.
 */
export type WalletConnectStatus = 'unconfigured' | 'starting' | 'ready' | 'failed'

/**
 * The latest pairing, wherever it started (deep link, scan or paste). A pair
 * asked for while WalletConnect is starting stays `pending` until it is ready.
 */
export type WalletConnectPairing =
  | { state: 'idle' }
  | { state: 'pending'; uri: string }
  | { state: 'paired'; uri: string }
  | { state: 'failed'; uri: string; error: unknown }

export type WalletConnectSnapshot = {
  status: WalletConnectStatus
  pairing: WalletConnectPairing
}

type Runtime = {
  snapshot: WalletConnectSnapshot
  listeners: Set<() => void>
  // Handles stay out of the observable snapshot.
  transport: WalletConnectTransport | null
  hasStarted: boolean
  /** The URI asked for before WalletConnect was ready, paired once it is. */
  queuedUri: string | null
  /** Identifies the latest pair; an older one's outcome is dropped. */
  pairingId: number
}

// One runtime per JS context: a Fast Refresh re-runs this module, and a second
// WalletKit and transport would answer every dapp message twice.
const RUNTIME_KEY = Symbol.for('lightspear.walletconnect')
const runtimeHolder = globalThis as typeof globalThis & { [RUNTIME_KEY]?: Runtime }
const runtime = (runtimeHolder[RUNTIME_KEY] ??= {
  snapshot: { status: 'unconfigured', pairing: { state: 'idle' } },
  listeners: new Set(),
  transport: null,
  hasStarted: false,
  queuedUri: null,
  pairingId: 0,
})

function update(next: Partial<WalletConnectSnapshot>) {
  runtime.snapshot = { ...runtime.snapshot, ...next }
  runtime.listeners.forEach(listener => listener())
}

export function getWalletConnectSnapshot() {
  return runtime.snapshot
}

export function subscribeWalletConnect(onChange: () => void) {
  runtime.listeners.add(onChange)
  return () => {
    runtime.listeners.delete(onChange)
  }
}

// A resume re-delivers requests and proposals the SDK may have dropped while
// the app was suspended or the wallet locked. It never rejects.
function resume() {
  void runtime.transport?.resume()
}

async function runPair(transport: WalletConnectTransport, uri: string) {
  const id = ++runtime.pairingId

  update({ pairing: { state: 'pending', uri } })

  try {
    await transport.pair(uri)
    if (id === runtime.pairingId) update({ pairing: { state: 'paired', uri } })
  } catch (error) {
    log.error('Pairing with a dapp failed', error)
    if (id === runtime.pairingId) update({ pairing: { state: 'failed', uri, error } })
  }
}

async function init(projectId: string, walletUrl: string) {
  // Captured before the await so the record points at the start, not at the
  // catch that observes the rejection.
  const origin = captureTraceOrigin()

  update({ status: 'starting' })

  let transport: WalletConnectTransport
  try {
    const walletKit = await WalletKit.init({
      core: new Core({ projectId }),
      metadata: {
        name: 'Lightspear',
        description: 'Lightspear wallet',
        url: walletUrl,
        icons: [],
      },
    })

    transport = createWalletConnectTransport({
      walletKit,
      dapps: walletCore.dapps,
      isUnlocked: () => walletCore.session.getStatus().isUnlocked,
      logger: log,
      clock: Date,
    })
    transport.start()
  } catch (error) {
    log.error('Starting WalletConnect failed', error, undefined, { originStack: origin.stack })
    runtime.queuedUri = null
    update({ status: 'failed' })
    if (runtime.snapshot.pairing.state === 'pending') {
      const { uri } = runtime.snapshot.pairing
      update({ pairing: { state: 'failed', uri, error } })
    }
    return
  }

  runtime.transport = transport
  walletCore.session.onUnlocked(resume)
  AppState.addEventListener('change', next => {
    if (next === 'active') resume()
  })
  // An unlock or a return to the foreground before this point found no
  // transport to resume.
  resume()

  update({ status: 'ready' })

  const queued = runtime.queuedUri
  runtime.queuedUri = null
  if (queued !== null) void runPair(transport, queued)
}

/**
 * Starts WalletConnect once for the life of the process, independent of the
 * wallet's lock: requests that arrive while locked wait for the unlock in the
 * core. Without configuration it stays `unconfigured`.
 */
export function startWalletConnect() {
  const projectId = Config.WALLETCONNECT_PROJECT_ID
  const walletUrl = Config.WALLETCONNECT_WALLET_URL

  if (runtime.hasStarted || !projectId || !walletUrl) return

  runtime.hasStarted = true
  void init(projectId, walletUrl)
}

/**
 * Pairs with a dapp from its `wc:` URI; its proposal then arrives as a dapp
 * request, which waits in the core while the wallet is locked. Asked for while
 * WalletConnect starts, the pair runs once it is ready. The outcome is the
 * snapshot's `pairing`.
 */
export function pairWalletConnect(uri: string) {
  startWalletConnect()

  const { transport } = runtime
  if (transport) {
    void runPair(transport, uri)
    return
  }

  if (runtime.snapshot.status === 'starting') {
    runtime.pairingId++
    runtime.queuedUri = uri
    update({ pairing: { state: 'pending', uri } })
    return
  }

  // Unconfigured or failed: the pairing screen shows why.
  runtime.queuedUri = null
  update({
    pairing: {
      state: 'failed',
      uri,
      error: new Error(`WalletConnect is ${runtime.snapshot.status}`),
    },
  })
}
