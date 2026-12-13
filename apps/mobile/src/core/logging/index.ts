import {
  type CaptureOriginPolicy,
  createConsoleTransport,
  createLogging,
  type LogLevel,
  type LogTransport,
} from '@repo/logger'
import Constants from 'expo-constants'
import * as Updates from 'expo-updates'
import { AppState, type ErrorUtils, Platform } from 'react-native'

import {
  createNativeFileTransport,
  type LogFileExport,
  type NativeFileTransport,
} from './transports/native-file'

export type { LogFileExport } from './transports/native-file'

export interface LoggingOptions {
  /**
   * Decides which levels capture a facade call site. Defaults to every level in
   * development and `warn`/`error` in production. Feature code must never make
   * this decision itself.
   */
  readonly captureOrigin?: CaptureOriginPolicy
  /** Additional transports composed at bootstrap, such as telemetry. */
  readonly transports?: readonly LogTransport[]
}

function defaultCaptureOriginPolicy(level: LogLevel): boolean {
  return __DEV__ || level === 'warn' || level === 'error'
}

let captureOriginPolicy: CaptureOriginPolicy = defaultCaptureOriginPolicy

// The console transport is registered at creation and never removed: it is the
// emergency fallback that must survive teardown of every optional transport.
const logging = createLogging({
  scope: {
    runtime: Platform.OS,
    appVersion: Constants.expoConfig?.version ?? 'unknown',
    runtimeVersion: Updates.runtimeVersion ?? 'unknown',
    updateId: Updates.updateId ?? 'embedded',
  },
  transports: [createConsoleTransport({ debug: __DEV__ })],
  captureOrigin: (level, kind) => captureOriginPolicy(level, kind),
})

export const logger = logging.logger

export const addTransport = logging.addTransport

type PromiseRejectionTrackingOptions = {
  allRejections?: boolean
  onUnhandled?(id: number, rejection: unknown): void
  onHandled?(id: number): void
}

type GlobalErrorRuntime = {
  ErrorUtils?: ErrorUtils
  HermesInternal?: {
    enablePromiseRejectionTracker?(options: PromiseRejectionTrackingOptions): void
  }
}

let isInitialized = false
let nativeFileTransport: NativeFileTransport | undefined
let teardowns: (() => void)[] = []

export function initLogging(options?: LoggingOptions): void {
  if (isInitialized) return
  isInitialized = true

  if (options?.captureOrigin !== undefined) captureOriginPolicy = options.captureOrigin

  if (Platform.OS !== 'web') installNativeFileTransport()

  for (const transport of options?.transports ?? []) {
    teardowns.push(addTransport(transport))
  }

  installGlobalBackstops()
}

/**
 * Best-effort teardown for tests, HMR, and repeated bootstrap. The bootstrap
 * console transport and the Hermes rejection tracker survive: neither can be
 * unregistered, and both are safe to leave in place.
 */
export function disposeLogging(): void {
  for (const teardown of teardowns.reverse()) teardown()

  teardowns = []
  nativeFileTransport = undefined
  captureOriginPolicy = defaultCaptureOriginPolicy
  isInitialized = false
}

/**
 * Writes the retained native log window to one shareable file. Returns
 * `undefined` on web, before initialization, or when nothing is persisted yet.
 */
export function exportLogs(): LogFileExport | undefined {
  return nativeFileTransport?.exportLogs()
}

function installNativeFileTransport(): void {
  const fileTransport = createNativeFileTransport()
  nativeFileTransport = fileTransport

  const removeTransport = addTransport(fileTransport)
  const subscription = AppState.addEventListener('change', state => {
    if (state !== 'active') {
      void fileTransport.flush?.()
    }
  })

  teardowns.push(() => {
    subscription.remove()
    removeTransport()
    void fileTransport.dispose?.()
  })
}

// Terminal observers. Their own stack is the observation location, so automatic
// origin capture stays off and the received error remains the primary evidence.
function installGlobalBackstops(): void {
  const log = logger.child({ module: 'global-error' })

  if (Platform.OS === 'web') {
    const onError = (event: ErrorEvent): void => {
      log.error('Uncaught application error', event.error ?? event.message, undefined, {
        captureOrigin: false,
      })
    }

    const onRejection = (event: PromiseRejectionEvent): void => {
      log.error('Unhandled promise rejection', event.reason, undefined, { captureOrigin: false })
    }

    globalThis.addEventListener('error', onError)
    globalThis.addEventListener('unhandledrejection', onRejection)

    teardowns.push(() => {
      globalThis.removeEventListener('error', onError)
      globalThis.removeEventListener('unhandledrejection', onRejection)
    })

    return
  }

  const runtime = globalThis as GlobalErrorRuntime
  const previousHandler = runtime.ErrorUtils?.getGlobalHandler()

  runtime.ErrorUtils?.setGlobalHandler((error, isFatal) => {
    log.error(
      'Uncaught application error',
      error,
      { isFatal: isFatal ?? false },
      { captureOrigin: false },
    )

    // A fatal error ends the runtime long before the buffered flush interval.
    if (isFatal) void nativeFileTransport?.flush?.()

    previousHandler?.(error, isFatal)
  })

  teardowns.push(() => {
    if (previousHandler !== undefined) runtime.ErrorUtils?.setGlobalHandler(previousHandler)
  })

  // React Native enables the Hermes rejection tracker only in __DEV__, where
  // LogBox owns presentation and re-registering would replace it. Production
  // has no tracker to preserve.
  if (!__DEV__) {
    runtime.HermesInternal?.enablePromiseRejectionTracker?.({
      allRejections: true,
      onUnhandled(id, rejection) {
        log.error(
          'Unhandled promise rejection',
          rejection,
          { rejectionId: id },
          {
            captureOrigin: false,
          },
        )
      },
    })
  }
}
