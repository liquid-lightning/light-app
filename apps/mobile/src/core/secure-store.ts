import * as SecureStore from 'expo-secure-store'
import * as React from 'react'
import { Platform } from 'react-native'

import { logger } from './logging'

const log = logger.child({ module: 'secure-store' })

type UseStateHook<T> = [[boolean, T | null], (value: T | null) => void]

function useAsyncState<T>(initialValue: [boolean, T | null] = [true, null]): UseStateHook<T> {
  return React.useReducer(
    (state: [boolean, T | null], action: T | null = null): [boolean, T | null] => [false, action],
    initialValue,
  ) as UseStateHook<T>
}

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

export function useStorageState(key: string): UseStateHook<string> {
  // Public
  const [state, setState] = useAsyncState<string>()

  // Get
  React.useEffect(() => {
    void getStorageItemAsync(key).then(value => {
      setState(value)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // Set
  const setValue = React.useCallback(
    (value: string | null) => {
      setState(value)
      void setStorageItemAsync(key, value)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  )

  return [state, setValue]
}
