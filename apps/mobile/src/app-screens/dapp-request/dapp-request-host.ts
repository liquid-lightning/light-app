import { router } from 'expo-router'

import { walletCore } from '@/core/wallet'

type Runtime = {
  hasStarted: boolean
  hasActive: boolean
}

// One runtime per JS context: a Fast Refresh re-runs this module, and a second
// subscription would open the page twice.
const RUNTIME_KEY = Symbol.for('lightspear.dapp-request-host')
const runtimeHolder = globalThis as typeof globalThis & { [RUNTIME_KEY]?: Runtime }
const runtime = (runtimeHolder[RUNTIME_KEY] ??= { hasStarted: false, hasActive: false })

/**
 * Opens the dapp request page whenever the core puts a confirmation on screen.
 * The confirmation queue is an external store with no user event to open the
 * page from; a tapped notification only brings the app forward. The root
 * layout's guard removes the page once nothing is active.
 */
export const dappRequestHost = {
  /** Once per process, before the first confirmation can show. */
  start() {
    if (runtime.hasStarted) return

    runtime.hasStarted = true
    runtime.hasActive = walletCore.confirmations.getActive() !== null
    walletCore.confirmations.subscribe(() => {
      const hasActive = walletCore.confirmations.getActive() !== null

      // The queue shows one confirmation after another on the same page; only
      // its first one opens it. Navigation is queued until the next render,
      // where the page's guard already lets it in. Singular: never a second copy.
      if (hasActive && !runtime.hasActive)
        router.push('/dapp-request', { dangerouslySingular: true })

      runtime.hasActive = hasActive
    })
  },
}
