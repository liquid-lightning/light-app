import { reportError } from './report'

let installed = false

/**
 * Backstop for failures that escaped every owner. Install once at the
 * composition root, before the first render. Listeners only observe, so they
 * never capture their own stack as the failure origin.
 */
export function installGlobalErrorListeners(): void {
  if (installed) return
  installed = true

  window.addEventListener('error', event => {
    reportError(event.error, {
      captureOrigin: false,
      module: 'global',
      message: event.message || 'Unhandled error',
      context: {
        mechanism: 'window.error',
        filename: event.filename,
        line: event.lineno,
        column: event.colno,
      },
    })
  })

  window.addEventListener('unhandledrejection', event => {
    reportError(event.reason, {
      captureOrigin: false,
      module: 'global',
      message: 'Unhandled promise rejection',
      context: { mechanism: 'window.unhandledrejection' },
    })
  })
}
