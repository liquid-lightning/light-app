import { WalletKit } from '@reown/walletkit'
import { captureTraceOrigin } from '@repo/logger'
import { BIP122_NAMESPACE } from '@repo/wallet-rpc'
import {
  createWalletConnectTransport,
  type WalletConnectTransport,
} from '@repo/walletconnect-transport'
import { Core } from '@walletconnect/core'
import Constants from 'expo-constants'
import { AppState } from 'react-native'
import { create, type StoreApi, type UseBoundStore } from 'zustand'

import { Config } from '@/config'
import { requestAttentionPermission } from '@/core/attention/permission'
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

type WalletConnectState = {
  status: WalletConnectStatus
  pairing: WalletConnectPairing
}

type Runtime = {
  useStore: UseBoundStore<StoreApi<WalletConnectState>>
  // Handles stay out of the observable state.
  transport: WalletConnectTransport | null
  /** The URI asked for before WalletConnect was ready, paired once it is. */
  queuedUri: string | null
  /** Identifies the latest pair; an older one's outcome is dropped. */
  pairingId: number
}

// One runtime per JS context: a Fast Refresh re-runs this module, and a second
// WalletKit and transport would answer every dapp message twice; the store
// stays with the handles it describes.
const RUNTIME_KEY = Symbol.for('lightspear.walletconnect')
const runtimeHolder = globalThis as typeof globalThis & { [RUNTIME_KEY]?: Runtime }
const runtime = (runtimeHolder[RUNTIME_KEY] ??= {
  useStore: create<WalletConnectState>()(() => ({
    status: 'unconfigured',
    pairing: { state: 'idle' },
  })),
  transport: null,
  queuedUri: null,
  pairingId: 0,
})
const useWalletConnectStore = runtime.useStore

function setPairing(pairing: WalletConnectPairing) {
  useWalletConnectStore.setState({ pairing })
}

/** The app's first scheme; the second (`wc`) only receives pairing URIs. */
function appScheme(): string | undefined {
  const scheme = Constants.expoConfig?.scheme

  return Array.isArray(scheme) ? scheme[0] : scheme
}

/** The wallet as WalletKit presents it to dapps, from the app's config. */
function walletMetadata(walletUrl: string) {
  const scheme = appScheme()

  return {
    name: Constants.expoConfig?.name ?? '',
    description: Constants.expoConfig?.description ?? '',
    url: walletUrl,
    icons: Config.WALLETCONNECT_WALLET_ICON_URL ? [Config.WALLETCONNECT_WALLET_ICON_URL] : [],
    // WalletConnect mobile linking: where a dapp sends the person back to the wallet.
    ...(scheme !== undefined && { redirect: { native: `${scheme}://` } }),
  }
}

// A resume re-delivers requests and proposals the SDK may have dropped while
// the app was suspended or the wallet locked. It never rejects.
function resume() {
  void runtime.transport?.resume()
}

async function runPair(transport: WalletConnectTransport, uri: string) {
  const id = ++runtime.pairingId

  // A paired dapp's requests may wait while the app is in the background; the
  // permission to say so is asked alongside, never in the pairing's way.
  void requestAttentionPermission()
  setPairing({ state: 'pending', uri })

  try {
    await transport.pair(uri)
    if (id === runtime.pairingId) setPairing({ state: 'paired', uri })
  } catch (error) {
    log.error('Pairing with a dapp failed', error)
    if (id === runtime.pairingId) setPairing({ state: 'failed', uri, error })
  }
}

async function init(projectId: string, walletUrl: string) {
  // Captured before the await so the record points at the start, not at the
  // catch that observes the rejection.
  const origin = captureTraceOrigin()

  useWalletConnectStore.setState({ status: 'starting' })

  let transport: WalletConnectTransport
  try {
    const walletKit = await WalletKit.init({
      core: new Core({ projectId }),
      metadata: walletMetadata(walletUrl),
    })

    transport = createWalletConnectTransport({
      walletKit,
      dapps: walletCore.dapps,
      // Each dapp-serving chain family's CAIP-2 namespace is listed here as families are added.
      namespaces: [BIP122_NAMESPACE],
      isUnlocked: () => walletCore.session.getStatus().isUnlocked,
      logger: log,
      clock: Date,
    })
    transport.start()
  } catch (error) {
    log.error('Starting WalletConnect failed', error, undefined, { originStack: origin.stack })
    runtime.queuedUri = null
    const { pairing } = useWalletConnectStore.getState()
    useWalletConnectStore.setState({
      status: 'failed',
      ...(pairing.state === 'pending' && {
        pairing: { state: 'failed', uri: pairing.uri, error },
      }),
    })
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

  useWalletConnectStore.setState({ status: 'ready' })

  const queued = runtime.queuedUri
  runtime.queuedUri = null
  if (queued !== null) void runPair(transport, queued)
}

/**
 * Starts WalletConnect once for the life of the process, independent of the
 * wallet's lock: requests that arrive while locked wait for the unlock in the
 * core. Without configuration it stays `unconfigured`.
 */
function start() {
  const projectId = Config.WALLETCONNECT_PROJECT_ID
  const walletUrl = Config.WALLETCONNECT_WALLET_URL

  if (useWalletConnectStore.getState().status !== 'unconfigured' || !projectId || !walletUrl) {
    return
  }

  void init(projectId, walletUrl)
}

/**
 * Pairs with a dapp from its `wc:` URI; its proposal then arrives as a dapp
 * request, which waits in the core while the wallet is locked. Asked for while
 * WalletConnect starts, the pair runs once it is ready. The outcome is the
 * store's `pairing`.
 */
function pair(uri: string) {
  start()

  const { transport } = runtime
  if (transport) {
    void runPair(transport, uri)
    return
  }

  const { status } = useWalletConnectStore.getState()

  if (status === 'starting') {
    runtime.pairingId++
    runtime.queuedUri = uri
    setPairing({ state: 'pending', uri })
    return
  }

  // Unconfigured or failed: the pairing screen shows why.
  runtime.queuedUri = null
  setPairing({ state: 'failed', uri, error: new Error(`WalletConnect is ${status}`) })
}

/**
 * Forgets a finished pairing before the pairing screen opens again: a paired
 * one keeps the screen closed (the root layout's guard), so the screen leaves
 * once a pairing succeeds. A pairing still running stays.
 */
function forgetPairing() {
  if (useWalletConnectStore.getState().pairing.state === 'paired') setPairing({ state: 'idle' })
}

export const walletConnectStore = {
  useStore: useWalletConnectStore,
  start,
  pair,
  forgetPairing,
}
