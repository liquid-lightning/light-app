import { createConsoleTransport, createLogging } from '@repo/logger'

import packageJson from '../../package.json'

const isDev = import.meta.env.DEV

// Process-local root: the console transport is always present as the early and
// emergency fallback; persistence or telemetry transports join via
// `addLogTransport` from their own integration modules.
const logging = createLogging({
  scope: {
    runtime: 'web',
    version: packageJson.version,
    mode: import.meta.env.MODE,
  },
  transports: [createConsoleTransport({ debug: isDev })],
  // Every call site in development; only warnings and errors in production.
  captureOrigin: isDev ? true : level => level === 'warn' || level === 'error',
})

export const logger = logging.logger
export const addLogTransport = logging.addTransport
