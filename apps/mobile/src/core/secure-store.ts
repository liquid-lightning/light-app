import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

import { logger } from './logging'

const log = logger.child({ module: 'secure-store' })

export async function getStorageItemAsync(key: string) {
  if (Platform.OS === 'web') {
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(key)
      }
    } catch (e) {
      log.error('Local storage is unavailable', e, { operation: 'read' })
    }

    return null
  } else {
    return await SecureStore.getItemAsync(key)
  }
}

export async function setStorageItemAsync(key: string, value: string | null) {
  if (Platform.OS === 'web') {
    try {
      if (value === null) {
        localStorage.removeItem(key)
      } else {
        localStorage.setItem(key, value)
      }
    } catch (e) {
      log.error('Local storage is unavailable', e, { operation: 'write' })
    }
  } else {
    if (value == null) {
      await SecureStore.deleteItemAsync(key)
    } else {
      await SecureStore.setItemAsync(key, value)
    }
  }
}
