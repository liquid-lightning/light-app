import * as Notifications from 'expo-notifications'

import { logger } from '@/core/logging'

import { ensureDappRequestsChannel } from './channel'

const log = logger.child({ module: 'attention' })

/**
 * Asks for permission to notify about waiting dapp requests, only while it is not granted and the
 * OS still lets the app ask. Never rejects.
 */
export async function requestAttentionPermission(): Promise<void> {
  try {
    await ensureDappRequestsChannel()

    const { granted, canAskAgain } = await Notifications.getPermissionsAsync()

    if (granted || !canAskAgain) return

    await Notifications.requestPermissionsAsync()
  } catch (error) {
    // Without the permission requests still reach the app; only the background notice is lost.
    log.warn('Asking for notification permission failed', { error })
  }
}
