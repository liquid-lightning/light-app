import type { LogFields } from '@repo/logger'

import { logger } from '@/core/logging'

interface ReportOptions {
  /** `false` for infrastructure observers that would only capture their own frame. */
  captureOrigin?: boolean
  context?: LogFields
  /** Stable message; defaults to the error's own message. */
  message?: string
  module?: string
  /** Origin captured before an async boundary, e.g. a mutation call site. */
  originStack?: string
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string' && error) return error
  return 'Unknown error'
}

/**
 * Diagnostic report of a failure. Records the value as received: no
 * conversion, no stack rewriting. Does not show anything to the user.
 */
export function reportError(error: unknown, options: ReportOptions = {}): void {
  const log = options.module ? logger.child({ module: options.module }) : logger

  log.error(options.message ?? getErrorMessage(error), error, options.context, {
    captureOrigin: options.captureOrigin,
    originStack: options.originStack,
  })
}

/** An unexpected but recoverable state or an applied fallback. */
export function reportWarning(
  message: string,
  options: Pick<ReportOptions, 'context' | 'module'> = {},
): void {
  const log = options.module ? logger.child({ module: options.module }) : logger

  log.warn(message, options.context)
}
