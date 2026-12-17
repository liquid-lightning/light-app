/**
 * `expo-local-authentication` in a Storybook run (see metro.config.js): a device with Face ID
 * enrolled whose prompt never opens; every attempt reads as the user dismissing it, so a story
 * never unlocks or enables anything.
 */
import type { LocalAuthenticationResult } from 'expo-local-authentication'

export enum AuthenticationType {
  FINGERPRINT = 1,
  FACIAL_RECOGNITION = 2,
  IRIS = 3,
}

export enum SecurityLevel {
  NONE = 0,
  SECRET = 1,
  BIOMETRIC_WEAK = 2,
  BIOMETRIC_STRONG = 3,
}

export async function hasHardwareAsync(): Promise<boolean> {
  return true
}

export async function isEnrolledAsync(): Promise<boolean> {
  return true
}

export async function getEnrolledLevelAsync(): Promise<SecurityLevel> {
  return SecurityLevel.BIOMETRIC_STRONG
}

export async function supportedAuthenticationTypesAsync(): Promise<AuthenticationType[]> {
  return [AuthenticationType.FACIAL_RECOGNITION]
}

export async function authenticateAsync(): Promise<LocalAuthenticationResult> {
  return { success: false, error: 'user_cancel' }
}

export async function cancelAuthenticate(): Promise<void> {}
