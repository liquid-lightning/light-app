import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'

import i18n from '@/core/localization'

/** The Android channel that notifications about waiting dapp requests post to. */
export const DAPP_REQUESTS_CHANNEL_ID = 'dapp-requests'

/**
 * Creates (or updates) the dapp request channel on Android, where a notification needs its
 * channel and Android 13+ asks for permission only once a channel exists. Nothing elsewhere.
 */
export async function ensureDappRequestsChannel(): Promise<void> {
  if (Platform.OS !== 'android') return

  await Notifications.setNotificationChannelAsync(DAPP_REQUESTS_CHANNEL_ID, {
    importance: Notifications.AndroidImportance.HIGH,
    name: i18n.t('Dapp requests'),
  })
}
