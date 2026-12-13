// Platform-neutral logging contract: no DOM, Node, or framework APIs here.
// Runtimes compose their own root logger and transports at bootstrap.

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'
export type LogKind = 'log' | 'event'
export type LogFields = Readonly<Record<string, unknown>>

export interface TraceOrigin {
  readonly stack?: string
}

export interface LogCallOptions {
  /** Overrides the root capture policy for this call. */
  readonly captureOrigin?: boolean
  /** An origin captured earlier, before an async boundary. */
  readonly originStack?: string
}

export interface LogRecord {
  readonly timestamp: number
  readonly kind: LogKind
  readonly level: LogLevel
  readonly message: string
  readonly scope: LogFields
  readonly context?: LogFields
  readonly error?: unknown
  readonly originStack?: string
}

export interface LogTransport {
  write(record: LogRecord): void | Promise<void>
  flush?(): void | Promise<void>
  dispose?(): void | Promise<void>
}

export interface Logger {
  debug(message: string, context?: LogFields, options?: LogCallOptions): void
  info(message: string, context?: LogFields, options?: LogCallOptions): void
  warn(message: string, context?: LogFields, options?: LogCallOptions): void
  error(message: string, error?: unknown, context?: LogFields, options?: LogCallOptions): void
  /** A tracked application event; `name` is a stable machine contract. */
  event(name: string, context?: LogFields, options?: LogCallOptions): void
  child(scope: LogFields): Logger
}

export interface Logging {
  readonly logger: Logger
  addTransport: (transport: LogTransport) => () => void
  flush(): Promise<void>
  dispose(): Promise<void>
}

export type CaptureOriginPolicy = (level: LogLevel, kind: LogKind) => boolean

function reportTransportFailure(error: unknown, record: LogRecord): void {
  console.warn('[logging] transport failed', {
    error,
    level: record.level,
    message: record.message,
  })
}

type ErrorWithStack = {
  stack?: string
}

type ErrorConstructorWithCapture = ErrorConstructor & {
  captureStackTrace?(target: ErrorWithStack, constructor?: (...args: never[]) => unknown): void
}

/**
 * Captures the current call stack without this helper's own frame. Call it
 * synchronously before work crosses an async boundary.
 */
export function captureTraceOrigin(): TraceOrigin {
  const target: ErrorWithStack = {}
  const ErrorRuntime = Error as ErrorConstructorWithCapture

  if (typeof ErrorRuntime.captureStackTrace === 'function') {
    ErrorRuntime.captureStackTrace(target, captureTraceOrigin)
    return { stack: target.stack }
  }

  return { stack: new Error('Operation origin').stack }
}

export function createLogging({
  scope = {},
  transports: initialTransports = [],
  now = Date.now,
  onTransportError = reportTransportFailure,
  captureOrigin = false,
}: {
  scope?: LogFields
  transports?: readonly LogTransport[]
  now?: () => number
  onTransportError?: (error: unknown, record: LogRecord) => void
  captureOrigin?: boolean | CaptureOriginPolicy
} = {}): Logging {
  const transports = new Set(initialTransports)

  function shouldCaptureOrigin(level: LogLevel, kind: LogKind): boolean {
    return typeof captureOrigin === 'function' ? captureOrigin(level, kind) : captureOrigin
  }

  function dispatch(record: LogRecord): void {
    for (const transport of transports) {
      try {
        const result = transport.write(record)
        if (result instanceof Promise) {
          void result.catch(error => {
            onTransportError(error, record)
          })
        }
      } catch (error) {
        onTransportError(error, record)
      }
    }
  }

  function createLogger(parentScope: LogFields): Logger {
    function write(
      kind: LogKind,
      level: LogLevel,
      message: string,
      context?: LogFields,
      error?: unknown,
      originStack?: string,
    ): void {
      dispatch({
        timestamp: now(),
        kind,
        level,
        message,
        scope: parentScope,
        ...(context === undefined ? {} : { context: { ...context } }),
        ...(error === undefined ? {} : { error }),
        ...(originStack === undefined ? {} : { originStack }),
      })
    }

    // Origins are captured inside each public method so the method itself,
    // not a shared private helper, is the leading frame.
    return {
      debug(message, context, options) {
        write(
          'log',
          'debug',
          message,
          context,
          undefined,
          options?.originStack ??
            ((options?.captureOrigin ?? shouldCaptureOrigin('debug', 'log'))
              ? captureTraceOrigin().stack
              : undefined),
        )
      },
      info(message, context, options) {
        write(
          'log',
          'info',
          message,
          context,
          undefined,
          options?.originStack ??
            ((options?.captureOrigin ?? shouldCaptureOrigin('info', 'log'))
              ? captureTraceOrigin().stack
              : undefined),
        )
      },
      warn(message, context, options) {
        write(
          'log',
          'warn',
          message,
          context,
          undefined,
          options?.originStack ??
            ((options?.captureOrigin ?? shouldCaptureOrigin('warn', 'log'))
              ? captureTraceOrigin().stack
              : undefined),
        )
      },
      error(message, error, context, options) {
        write(
          'log',
          'error',
          message,
          context,
          error,
          options?.originStack ??
            ((options?.captureOrigin ?? shouldCaptureOrigin('error', 'log'))
              ? captureTraceOrigin().stack
              : undefined),
        )
      },
      event(name, context, options) {
        write(
          'event',
          'info',
          name,
          context,
          undefined,
          options?.originStack ??
            ((options?.captureOrigin ?? shouldCaptureOrigin('info', 'event'))
              ? captureTraceOrigin().stack
              : undefined),
        )
      },
      child(childScope) {
        return createLogger({ ...parentScope, ...childScope })
      },
    }
  }

  async function settle(method: 'flush' | 'dispose'): Promise<void> {
    await Promise.allSettled(
      [...transports].map(async transport => {
        await transport[method]?.()
      }),
    )
  }

  return {
    logger: createLogger({ ...scope }),
    addTransport(transport) {
      transports.add(transport)
      return () => {
        transports.delete(transport)
      }
    },
    flush() {
      return settle('flush')
    },
    async dispose() {
      await settle('flush')
      await settle('dispose')
      transports.clear()
    },
  }
}

export { createConsoleTransport } from './transports/console'
