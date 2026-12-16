// Plain-console transport: browser DevTools and the early/emergency fallback.
import superjson from 'superjson'

import type { LogFields, LogTransport } from '../index'

function withSerializedToString(fields: LogFields): LogFields {
  const consoleFields = { ...fields }

  Object.defineProperty(consoleFields, 'toString', {
    enumerable: false,
    value: () => {
      try {
        return superjson.stringify(fields)
      } catch {
        return '[unserializable log fields]'
      }
    },
  })

  return consoleFields
}

export function createConsoleTransport({ debug = true }: { debug?: boolean } = {}): LogTransport {
  return {
    write(record) {
      if (record.level === 'debug' && !debug) {
        return
      }

      const prefix =
        record.kind === 'event'
          ? `[EVENT] ${record.message}`
          : `[${record.level.toUpperCase()}] ${record.message}`
      const fields =
        record.context === undefined
          ? withSerializedToString(record.scope)
          : {
              scope: withSerializedToString(record.scope),
              context: withSerializedToString(record.context),
            }
      const diagnostics =
        record.originStack === undefined ? fields : { ...fields, originStack: record.originStack }

      if (record.level === 'error') {
        console.error(prefix, diagnostics, record.error)
        return
      }

      console[record.level](prefix, diagnostics)
    },
  }
}
