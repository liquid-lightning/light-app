import { openBrowserAsync } from 'expo-web-browser'

import { logger } from '@/core/logging'

const log = logger.child({ module: 'open-explorer' })

/** Opens a block explorer page in the in-app browser (light-app `openExplorer`). */
export function openExplorer(url: string) {
  openBrowserAsync(url).catch((error: unknown) => {
    log.error('Opening the explorer failed', error)
  })
}
