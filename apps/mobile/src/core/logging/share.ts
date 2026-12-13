import * as Sharing from 'expo-sharing'

import { exportLogs } from '.'

/**
 * Hands the retained log window to the platform share sheet. Returns `false`
 * when nothing has been persisted yet or the runtime cannot share, so the
 * caller owns the resulting user feedback.
 *
 * Kept out of the facade so ordinary logging does not pull the sharing module
 * into the bootstrap import graph.
 */
export async function shareLogs(): Promise<boolean> {
  const logFile = exportLogs()
  if (logFile === undefined) return false

  if (!(await Sharing.isAvailableAsync())) return false

  await Sharing.shareAsync(logFile.uri, {
    mimeType: 'text/plain',
    UTI: 'public.plain-text',
    dialogTitle: 'Share application logs',
  })

  return true
}
