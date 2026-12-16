import type { LogRecord, LogTransport } from '@repo/logger'
import { Directory, File, Paths } from 'expo-file-system'

export interface LogFileExport {
  readonly uri: string
  readonly size: number
}

export interface NativeFileTransport extends LogTransport {
  /**
   * Flushes pending records and writes the retained window (rotated history
   * first) to a single shareable file. Returns `undefined` when nothing has
   * been persisted yet. Unlike `write`, this is an explicit user-facing
   * operation and reports filesystem failures to its caller.
   */
  exportLogs(): LogFileExport | undefined
}

const FLUSH_INTERVAL_MS = 400
const FLUSH_THRESHOLD = 50
const MAX_BUFFER_SIZE = 500
const MAX_FILE_SIZE = 2 * 1024 * 1024
const EXPORT_FILE_NAME = 'app-logs.jsonl'

function stringifyUnknown(error: unknown): string {
  try {
    const serialized = JSON.stringify(error)
    if (serialized && serialized !== '{}') return serialized
  } catch {
    // String conversion below is the boundary-local fallback.
  }

  try {
    return String(error)
  } catch {
    return '[unserializable error]'
  }
}

function toStoredError(error: unknown): {
  errorStack?: string
  errorText?: string
} {
  if (error === undefined) return {}

  if (error instanceof Error) {
    return {
      errorText: `${error.name}: ${error.message}`,
      ...(error.stack === undefined ? {} : { errorStack: error.stack }),
    }
  }

  return { errorText: stringifyUnknown(error) }
}

function serialize(record: LogRecord): string | undefined {
  try {
    return JSON.stringify({
      ...record,
      error: undefined,
      ...toStoredError(record.error),
    })
  } catch {
    return undefined
  }
}

export function createNativeFileTransport(): NativeFileTransport {
  const directory = new Directory(Paths.document, 'logs')
  const file = new File(directory, 'app.jsonl')
  const rotatedFile = new File(directory, 'app.1.jsonl')

  let buffer: LogRecord[] = []
  let flushTimer: ReturnType<typeof setTimeout> | undefined

  function ensureFile(): void {
    directory.create({ idempotent: true, intermediates: true })
    if (!file.exists) file.create()
  }

  function rotateIfNeeded(): void {
    if ((file.size ?? 0) < MAX_FILE_SIZE) return
    if (rotatedFile.exists) rotatedFile.delete()
    file.copySync(rotatedFile)
    file.writeSync('')
  }

  function flush(): void {
    if (flushTimer !== undefined) {
      clearTimeout(flushTimer)
      flushTimer = undefined
    }
    if (buffer.length === 0) return

    const batch = buffer
    buffer = []
    const lines = batch.flatMap(record => {
      const serialized = serialize(record)
      return serialized === undefined ? [] : [serialized]
    })
    if (lines.length === 0) return

    try {
      ensureFile()
      rotateIfNeeded()
      file.writeSync(`${lines.join('\n')}\n`, { append: true })
    } catch (error) {
      console.warn('[logging] native file batch was dropped', error)
    }
  }

  function scheduleFlush(): void {
    if (flushTimer !== undefined) return
    flushTimer = setTimeout(flush, FLUSH_INTERVAL_MS)
  }

  function exportLogs(): LogFileExport | undefined {
    flush()

    const retained = [
      ...(rotatedFile.exists ? [rotatedFile.textSync()] : []),
      ...(file.exists ? [file.textSync()] : []),
    ].join('')

    if (retained.trim().length === 0) return undefined

    const destination = new File(Paths.cache, EXPORT_FILE_NAME)
    destination.create({ overwrite: true, intermediates: true })
    destination.writeSync(retained)

    return { uri: destination.uri, size: destination.size ?? retained.length }
  }

  return {
    exportLogs,
    write(record) {
      if (buffer.length >= MAX_BUFFER_SIZE) {
        const debugIndex = buffer.findIndex(candidate => candidate.level === 'debug')
        buffer.splice(debugIndex >= 0 ? debugIndex : 0, 1)
      }

      buffer.push(record)
      if (buffer.length >= FLUSH_THRESHOLD) {
        flush()
      } else {
        scheduleFlush()
      }
    },
    flush,
    dispose: flush,
  }
}
