import type { AuthenticationType, LocalAuthenticationError } from 'expo-local-authentication'
import {
  authenticateAsync,
  getEnrolledLevelAsync,
  hasHardwareAsync,
  isEnrolledAsync,
  SecurityLevel,
  supportedAuthenticationTypesAsync,
} from 'expo-local-authentication'
import { useCallback, useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { create } from 'zustand'
import { combine, createJSONStorage, persist } from 'zustand/middleware'

import { clearStoredPasscode, storePasscode, verifyPasscode } from '@/core/local-auth'
import { logger } from '@/core/logging'

import { zustandSecureStorage } from '../helpers'

const log = logger.child({ module: 'local-auth-store' })

// ─── Enums ────────────────────────────────────────────────────────────────────

export enum PasscodeStatuses {
  NotSet = 'not-set',
  Enabled = 'enabled',
  Disabled = 'disabled',
}

export enum BiometricStatuses {
  NotSupported = 'not-supported',
  NotEnrolled = 'not-enrolled',
  NotSet = 'not-set',
  Enabled = 'enabled',
  Disabled = 'disabled',
}

enum AppLockStatuses {
  Locked = 'locked',
  Unlocked = 'unlocked',
}

// What the user explicitly asked to configure, as opposed to what the app has
// not resolved yet. Overloading `NotSet` for both meanings is what broke the
// Profile toggles once biometrics became the primary factor.
export enum LocalAuthSetupRequests {
  Passcode = 'passcode',
  Biometrics = 'biometrics',
}

export enum UserActionsInLocalAuth {
  NeedToEnablePasscode = 'need-to-enable-passcode',
  NeedToEnableBiometrics = 'need-to-enable-biometrics',
  NeedToUnlock = 'need-to-unlock',
}

// ─── Constants ────────────────────────────────────────────────────────────────

export const MAX_ATTEMPTS = 5
// After MAX_FAILED_ATTEMPTS exhausted cycles the app is permanently locked.
// Lock durations escalate: 1 min → 2 min → 3 min → permanent (4th cycle).
const MAX_FAILED_ATTEMPTS = 4
const LOCK_DURATION_PER_CYCLE = 60_000 // 1 minute

// Outcomes where the user or the system dismissed the prompt deliberately.
const CANCELLED_AUTH_ERRORS: LocalAuthenticationError[] = [
  'user_cancel',
  'app_cancel',
  'system_cancel',
]

const UNLOCKED_STATE = {
  lockStatus: AppLockStatuses.Unlocked,
  attemptsLeft: MAX_ATTEMPTS,
  failedAttempts: 0,
  lockDeadline: null as number | null,
  isPermanentlyLocked: false,
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const getRawBiometricStatus = async (): Promise<BiometricStatuses> => {
  const isBiometricSupported = await hasHardwareAsync()

  if (!isBiometricSupported) return BiometricStatuses.NotSupported

  const isBiometricEnrolled = await isEnrolledAsync()

  if (!isBiometricEnrolled) return BiometricStatuses.NotEnrolled

  const enrollmentLevel = await getEnrolledLevelAsync()

  if (enrollmentLevel === SecurityLevel.SECRET || enrollmentLevel === SecurityLevel.NONE) {
    return BiometricStatuses.NotEnrolled
  }

  return BiometricStatuses.NotSet
}

// Pure function — deduplicates the decision tree used by multiple hooks.
//
// Order matters. An active lock outranks everything: a configured user who is
// not unlocked must reach the lockscreen regardless of any pending setup.
// Explicit requests come next, then the first-run resolution, where biometrics
// is the primary factor and the passcode is its fallback — so the user is
// never asked to set up both.
function getLocalAuthAction(
  passcodeStatus: PasscodeStatuses,
  biometricStatus: BiometricStatuses,
  isUnlocked: boolean,
  setupRequest: LocalAuthSetupRequests | null,
): UserActionsInLocalAuth | null {
  const isLocalAuthConfigured =
    biometricStatus === BiometricStatuses.Enabled || passcodeStatus === PasscodeStatuses.Enabled

  if (isLocalAuthConfigured && !isUnlocked) {
    return UserActionsInLocalAuth.NeedToUnlock
  }

  if (setupRequest === LocalAuthSetupRequests.Biometrics) {
    return UserActionsInLocalAuth.NeedToEnableBiometrics
  }

  if (setupRequest === LocalAuthSetupRequests.Passcode) {
    return UserActionsInLocalAuth.NeedToEnablePasscode
  }

  // `NotSet` for biometrics only occurs on a device that has them enrolled.
  if (biometricStatus === BiometricStatuses.NotSet) {
    return UserActionsInLocalAuth.NeedToEnableBiometrics
  }

  // Biometrics are unavailable, or were turned down in favour of a passcode.
  // Declining local auth altogether sets the passcode to Disabled rather than
  // NotSet, which is what keeps this from becoming a second forced step.
  if (biometricStatus !== BiometricStatuses.Enabled && passcodeStatus === PasscodeStatuses.NotSet) {
    return UserActionsInLocalAuth.NeedToEnablePasscode
  }

  return null
}

// ─── Store: state + simple setters only ──────────────────────────────────────

const useLocalAuthStore = create(
  persist(
    combine(
      {
        passcodeStatus: PasscodeStatuses.NotSet,
        biometricStatus: BiometricStatuses.NotSupported,
        // TODO: for android the response would be [1, 2]; verify order on iOS
        biometricAuthTypes: [] as AuthenticationType[],
        lockStatus: AppLockStatuses.Locked,

        attemptsLeft: MAX_ATTEMPTS,
        failedAttempts: 0,
        lockDeadline: null as number | null,
        isPermanentlyLocked: false,

        // Transient: an intent held only for the current session, never persisted.
        setupRequest: null as LocalAuthSetupRequests | null,

        _hasHydrated: false,
        _hydrationError: null as unknown,
      },
      setState => ({
        requestSetup: (setupRequest: LocalAuthSetupRequests) => setState({ setupRequest }),
        setPasscodeEnabled: () =>
          setState({
            passcodeStatus: PasscodeStatuses.Enabled,
            setupRequest: null,
            ...UNLOCKED_STATE,
          }),
        setBiometricsEnabled: () =>
          setState({
            biometricStatus: BiometricStatuses.Enabled,
            setupRequest: null,
            ...UNLOCKED_STATE,
          }),
        clearPasscode: () =>
          setState({ passcodeStatus: PasscodeStatuses.Disabled, setupRequest: null }),
        setBiometricStatus: (biometricStatus: BiometricStatuses) => setState({ biometricStatus }),
        disableBiometrics: () =>
          setState({ biometricStatus: BiometricStatuses.Disabled, setupRequest: null }),
        // Turning biometrics down in favour of a passcode: the request moves
        // rather than clears, so the passcode step is reached from either the
        // first-run path or an explicit toggle.
        switchToPasscodeSetup: () =>
          setState({
            biometricStatus: BiometricStatuses.Disabled,
            setupRequest: LocalAuthSetupRequests.Passcode,
          }),
        // Declining local auth outright. Both are set to Disabled so neither
        // setup step is offered again until the user asks for it.
        skipLocalAuth: () =>
          setState({
            biometricStatus: BiometricStatuses.Disabled,
            passcodeStatus: PasscodeStatuses.Disabled,
            setupRequest: null,
          }),
        setBiometricAuthTypes: (biometricAuthTypes: AuthenticationType[]) =>
          setState({ biometricAuthTypes }),
        setLockStatus: (lockStatus: AppLockStatuses) => setState({ lockStatus }),
        setLockState: (lockState: {
          lockStatus: AppLockStatuses
          attemptsLeft: number
          failedAttempts: number
          lockDeadline: number | null
          isPermanentlyLocked: boolean
        }) => setState(lockState),
        // Bug fix: old code did attemptsLeft + 1 (= 0 + 1 = 1). Reset to MAX_ATTEMPTS instead.
        resetLockDeadline: () => setState({ lockDeadline: null, attemptsLeft: MAX_ATTEMPTS }),
        setHasHydrated: (value: boolean) => setState({ _hasHydrated: value }),
        setHydrationError: (error: unknown) =>
          setState({ _hydrationError: error, _hasHydrated: true }),
        resetStore: () =>
          setState({
            passcodeStatus: PasscodeStatuses.NotSet,
            biometricStatus: BiometricStatuses.NotSet,
            setupRequest: null,
            ...UNLOCKED_STATE,
          }),
      }),
    ),
    {
      name: 'local-auth-store',
      version: 2,
      storage: createJSONStorage(() => zustandSecureStorage),

      // A read failure for a credential store is an error, not an empty store:
      // reporting it as "nothing saved" would present a decrypt failure as a
      // fresh install and send the user straight into passcode enrollment.
      onRehydrateStorage: () => (state, error) => {
        if (error) {
          log.error('Local auth store failed to rehydrate', error)
          useLocalAuthStore.getState().setHydrationError(error)
          return
        }

        state?.setHasHydrated(true)
      },

      // Only fields that should survive a restart. lockStatus is deliberately
      // absent: its default is what locks the app on a cold start.
      partialize: state => ({
        passcodeStatus: state.passcodeStatus,
        biometricStatus: state.biometricStatus,
        biometricAuthTypes: state.biometricAuthTypes,
        attemptsLeft: state.attemptsLeft,
        failedAttempts: state.failedAttempts,
        lockDeadline: state.lockDeadline,
        isPermanentlyLocked: state.isPermanentlyLocked,
      }),
    },
  ),
)

// ─── Derived state ────────────────────────────────────────────────────────────

const useIsUnlocked = () =>
  useLocalAuthStore(state => state.lockStatus) === AppLockStatuses.Unlocked

// ─── Logic hooks ──────────────────────────────────────────────────────────────

const useCheckBiometricStatus = () => {
  const biometricStatus = useLocalAuthStore(state => state.biometricStatus)
  const setBiometricStatus = useLocalAuthStore(state => state.setBiometricStatus)

  return useCallback(async () => {
    // Respect the user's explicit opt-out — never override Disabled.
    if (biometricStatus === BiometricStatuses.Disabled) return

    const rawStatus = await getRawBiometricStatus()

    if (biometricStatus === BiometricStatuses.Enabled) {
      // Bug fix: old code skipped the hardware check when status was Enabled.
      // If user removed biometric enrollment in system settings while app was closed,
      // downgrade to NotEnrolled so the biometric unlock UI disappears.
      if (
        rawStatus === BiometricStatuses.NotEnrolled ||
        rawStatus === BiometricStatuses.NotSupported
      ) {
        setBiometricStatus(rawStatus)
      }
      return
    }

    setBiometricStatus(rawStatus)
  }, [biometricStatus, setBiometricStatus])
}

const useCheckBiometricAuthTypes = () => {
  const setBiometricAuthTypes = useLocalAuthStore(state => state.setBiometricAuthTypes)

  return useCallback(async () => {
    setBiometricAuthTypes(await supportedAuthenticationTypesAsync())
  }, [setBiometricAuthTypes])
}

const useEnableBiometrics = () => {
  const setBiometricsEnabled = useLocalAuthStore(state => state.setBiometricsEnabled)

  return useCallback(async () => {
    // Currently, if user exhausts all biometric retries the device falls back to its
    // own passcode; any further retries open the device's passcode-enable screen.
    const result = await authenticateAsync()

    if (!result.success) {
      // Backing out of the OS prompt is an ordinary choice, not an incident.
      if (CANCELLED_AUTH_ERRORS.includes(result.error)) return false

      throw new Error(`Biometric authentication failed: ${result.error}`)
    }

    setBiometricsEnabled()

    return true
  }, [setBiometricsEnabled])
}

// Added: setting a passcode now writes to the keystore, so enrollment is async
// and owns both the stored hash and the status flag.
const useSetPasscode = () => {
  const setPasscodeEnabled = useLocalAuthStore(state => state.setPasscodeEnabled)

  return useCallback(
    async (passcode: string) => {
      await storePasscode(passcode)
      setPasscodeEnabled()
    },
    [setPasscodeEnabled],
  )
}

const useDisablePasscode = () => {
  const clearPasscode = useLocalAuthStore(state => state.clearPasscode)

  return useCallback(async () => {
    await clearStoredPasscode()
    clearPasscode()
  }, [clearPasscode])
}

const useCheckLockDeadline = () => {
  const lockDeadline = useLocalAuthStore(state => state.lockDeadline)
  const resetLockDeadline = useLocalAuthStore(state => state.resetLockDeadline)

  return useCallback(() => {
    if (lockDeadline !== null && lockDeadline < Date.now()) {
      resetLockDeadline()
    }
  }, [lockDeadline, resetLockDeadline])
}

const useTryUnlockWithPasscode = () => {
  const attemptsLeft = useLocalAuthStore(state => state.attemptsLeft)
  const failedAttempts = useLocalAuthStore(state => state.failedAttempts)
  const setLockState = useLocalAuthStore(state => state.setLockState)

  return useCallback(
    async (value: string): Promise<boolean> => {
      if (await verifyPasscode(value)) {
        setLockState(UNLOCKED_STATE)
        return true
      }

      const nextAttemptsLeft = attemptsLeft - 1

      if (nextAttemptsLeft === 0) {
        const nextFailedAttempts = failedAttempts + 1

        if (nextFailedAttempts >= MAX_FAILED_ATTEMPTS) {
          setLockState({
            lockStatus: AppLockStatuses.Locked,
            attemptsLeft: 0,
            failedAttempts: nextFailedAttempts,
            lockDeadline: null,
            isPermanentlyLocked: true,
          })
          return false
        }

        // Escalating timed lock: cycle 1 → 1 min, cycle 2 → 2 min, cycle 3 → 3 min
        setLockState({
          lockStatus: AppLockStatuses.Locked,
          attemptsLeft: 0,
          failedAttempts: nextFailedAttempts,
          lockDeadline: Date.now() + LOCK_DURATION_PER_CYCLE * nextFailedAttempts,
          isPermanentlyLocked: false,
        })
        return false
      }

      setLockState({
        lockStatus: AppLockStatuses.Locked,
        attemptsLeft: nextAttemptsLeft,
        failedAttempts,
        lockDeadline: null,
        isPermanentlyLocked: false,
      })
      return false
    },
    [attemptsLeft, failedAttempts, setLockState],
  )
}

// Skipping the biometrics step means different things in different contexts:
// during first-run setup it declines local auth outright, but reached from a
// Profile toggle it must leave an existing passcode alone.
const useSkipBiometricsSetup = () => {
  const setupRequest = useLocalAuthStore(state => state.setupRequest)
  const disableBiometrics = useLocalAuthStore(state => state.disableBiometrics)
  const skipLocalAuth = useLocalAuthStore(state => state.skipLocalAuth)

  return useCallback(async () => {
    if (setupRequest !== null) {
      disableBiometrics()
      return
    }

    await clearStoredPasscode()
    skipLocalAuth()
  }, [disableBiometrics, setupRequest, skipLocalAuth])
}

const useResetLocalAuth = () => {
  const resetStore = useLocalAuthStore(state => state.resetStore)
  const setBiometricStatus = useLocalAuthStore(state => state.setBiometricStatus)

  return useCallback(async () => {
    await clearStoredPasscode()
    resetStore()

    // Init runs once per process, so nothing else re-probes after a sign-out.
    // Leaving resetStore's NotSet in place would offer the biometrics setup
    // screen on a device that has none.
    setBiometricStatus(await getRawBiometricStatus())
  }, [resetStore, setBiometricStatus])
}

const useTryUnlockWithBiometrics = () => {
  const setLockState = useLocalAuthStore(state => state.setLockState)

  return useCallback(async (): Promise<boolean> => {
    const result = await authenticateAsync()

    if (!result.success) return false

    setLockState(UNLOCKED_STATE)
    return true
  }, [setLockState])
}

// ─── Lifecycle hooks ──────────────────────────────────────────────────────────

const useInitLocalAuthStore = () => {
  const checkBiometricStatus = useCheckBiometricStatus()
  const checkBiometricAuthTypes = useCheckBiometricAuthTypes()
  const checkLockDeadline = useCheckLockDeadline()

  return useCallback(async () => {
    await checkBiometricStatus()
    await checkBiometricAuthTypes()

    checkLockDeadline()
  }, [checkBiometricAuthTypes, checkBiometricStatus, checkLockDeadline])
}

// Re-locks the app whenever it returns to the foreground with an active passcode.
//
// We only re-lock if the app was *unlocked* before it went to background.
// This prevents the biometric prompt — which causes an active→inactive→active
// AppState cycle while the app is already locked — from re-locking the app and
// creating an infinite unlock loop.
const useAppStateLock = () => {
  const passcodeStatus = useLocalAuthStore(state => state.passcodeStatus)
  const biometricStatus = useLocalAuthStore(state => state.biometricStatus)
  const setLockStatus = useLocalAuthStore(state => state.setLockStatus)
  const appStateRef = useRef(AppState.currentState)
  // Tracks whether the app was unlocked at the moment it went to background.
  const wasUnlockedRef = useRef(false)

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextAppState => {
      // Snapshot lock state as the app leaves the foreground (only from 'active'
      // so we capture the real user-visible state, not intermediate transitions).
      if (nextAppState.match(/inactive|background/) && appStateRef.current === 'active') {
        wasUnlockedRef.current =
          useLocalAuthStore.getState().lockStatus === AppLockStatuses.Unlocked
      }

      // Re-lock on foreground only if the app was genuinely unlocked before
      // going to background (i.e. the user explicitly backgrounded it).
      if (
        appStateRef.current?.match(/inactive|background/) &&
        nextAppState === 'active' &&
        (passcodeStatus === PasscodeStatuses.Enabled ||
          biometricStatus === BiometricStatuses.Enabled) &&
        wasUnlockedRef.current
      ) {
        setLockStatus(AppLockStatuses.Locked)
      }

      appStateRef.current = nextAppState
    })

    return () => subscription.remove()
  }, [biometricStatus, passcodeStatus, setLockStatus])
}

// ─── Routing hooks ────────────────────────────────────────────────────────────

const useCurrentLocalAuthAction = (): UserActionsInLocalAuth | null => {
  const passcodeStatus = useLocalAuthStore(state => state.passcodeStatus)
  const biometricStatus = useLocalAuthStore(state => state.biometricStatus)
  const setupRequest = useLocalAuthStore(state => state.setupRequest)
  const isUnlocked = useIsUnlocked()

  return getLocalAuthAction(passcodeStatus, biometricStatus, isUnlocked, setupRequest)
}

const useUserNeedToLocalAuth = () => useCurrentLocalAuthAction() !== null

// ─── Public API ───────────────────────────────────────────────────────────────

export const localAuthStore = {
  useLocalAuthStore,

  useEnableBiometrics,
  useSetPasscode,
  useDisablePasscode,
  useSkipBiometricsSetup,
  useResetLocalAuth,
  useTryUnlockWithPasscode,
  useTryUnlockWithBiometrics,

  useInitLocalAuthStore,
  useAppStateLock,
  useCheckLockDeadline,

  useCurrentLocalAuthAction,
  useUserNeedToLocalAuth,
}
