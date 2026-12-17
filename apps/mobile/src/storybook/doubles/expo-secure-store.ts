/**
 * `expo-secure-store` in a Storybook run (see metro.config.js): an in-memory keychain, empty at
 * launch, so stories never read or write the wallet's secrets on the device.
 */

const items = new Map<string, string>()

// Accepted and ignored: an in-memory item has no keychain accessibility.
export const AFTER_FIRST_UNLOCK = 0
export const AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY = 1
export const ALWAYS = 2
export const WHEN_PASSCODE_SET_THIS_DEVICE_ONLY = 3
export const ALWAYS_THIS_DEVICE_ONLY = 4
export const WHEN_UNLOCKED = 5
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 6

export async function isAvailableAsync(): Promise<boolean> {
  return true
}

export async function getItemAsync(key: string): Promise<string | null> {
  return items.get(key) ?? null
}

export async function setItemAsync(key: string, value: string): Promise<void> {
  items.set(key, value)
}

export async function deleteItemAsync(key: string): Promise<void> {
  items.delete(key)
}

export function getItem(key: string): string | null {
  return items.get(key) ?? null
}

export function setItem(key: string, value: string): void {
  items.set(key, value)
}

export function canUseBiometricAuthentication(): boolean {
  return false
}
