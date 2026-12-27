import type { AuthenticationType, LocalAuthenticationError } from 'expo-local-authentication'
import {
  authenticateAsync,
  getEnrolledLevelAsync,
  hasHardwareAsync,
  isEnrolledAsync,
  SecurityLevel,
  supportedAuthenticationTypesAsync,
} from 'expo-local-authentication'
import { useCallback } from 'react'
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

/** How a biometric prompt ended, for unlocking and for confirming alike. */
export enum BiometricAuthResults {
  Succeeded = 'succeeded',
  Cancelled = 'cancelled',
  Failed = 'failed',
}

// The system prompt's outcome, before the caller decides what success does.
// Without biometrics, or after failed tries, the system asks for the phone's
// passcode itself. The library throws without a message, before any prompt opens.
async function promptBiometrics(promptMessage: string): Promise<BiometricAuthResults> {
  const result = await authenticateAsync({ promptMessage })

  if (result.success) return BiometricAuthResults.Succeeded

  return CANCELLED_AUTH_ERRORS.includes(result.error)
    ? BiometricAuthResults.Cancelled
    : BiometricAuthResults.Failed
}

// ─── Constants ────────────────────────────────────────────────────────────────

export const MAX_ATTEMPTS = 5
// After MAX_FAILED_ATTEMPTS exhausted cycles the app is permanently locked.
// Lock durations escalate: 1 min → 2 min → 3 min → permanent (4th cycle),
// see getFailedAttemptState.
const MAX_FAILED_ATTEMPTS = 4
const LOCK_DURATION_PER_CYCLE = 60_000 // 1 minute

// Outcomes where the user or the system dismissed the prompt deliberately.
const CANCELLED_AUTH_ERRORS: LocalAuthenticationError[] = [
  'user_cancel',
  'app_cancel',
  'system_cancel',
]

// The passcode attempt counter and its lockout. Unlocking and confirming share
// it, so a sensitive action cannot be used to guess around the lockscreen.
const INITIAL_ATTEMPT_STATE = {
  attemptsLeft: MAX_ATTEMPTS,
  failedAttempts: 0,
  lockDeadline: null as number | null,
  isPermanentlyLocked: false,
}

type AttemptState = typeof INITIAL_ATTEMPT_STATE

const UNLOCKED_STATE = {
  lockStatus: AppLockStatuses.Unlocked,
  ...INITIAL_ATTEMPT_STATE,
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const getRawBiometricStatus = async (): Promise<BiometricStatuses> => {
  const isBiometricSupported = await hasHardwareAsync()

  if (!isBiometricSupported) return BiometricStatuses.NotSupported

  // Not `getEnrolledLevelAsync`: on iOS it reads biometrics locked out by failed
  // tries as absent, and the app would then offer to set a new passcode.
  const isBiometricEnrolled = await isEnrolledAsync()

  return isBiometricEnrolled ? BiometricStatuses.NotSet : BiometricStatuses.NotEnrolled
}

// One wrong passcode. A cycle ends when its attempts run out: cycles 1-3 lock
// for 1, 2 and 3 minutes, the MAX_FAILED_ATTEMPTS-th locks permanently.
function getFailedAttemptState(attemptsLeft: number, failedAttempts: number): AttemptState {
  const nextAttemptsLeft = attemptsLeft - 1

  if (nextAttemptsLeft > 0) {
    return { ...INITIAL_ATTEMPT_STATE, attemptsLeft: nextAttemptsLeft, failedAttempts }
  }

  const nextFailedAttempts = failedAttempts + 1

  if (nextFailedAttempts >= MAX_FAILED_ATTEMPTS) {
    return {
      attemptsLeft: 0,
      failedAttempts: nextFailedAttempts,
      lockDeadline: null,
      isPermanentlyLocked: true,
    }
  }

  return {
    attemptsLeft: 0,
    failedAttempts: nextFailedAttempts,
    lockDeadline: Date.now() + LOCK_DURATION_PER_CYCLE * nextFailedAttempts,
    isPermanentlyLocked: false,
  }
}

// Pure function — deduplicates the decision tree used by multiple hooks.
//
// Order matters. An active lock outranks everything: a configured user who is
// not unlocked must reach the lockscreen regardless of any pending setup.
// Explicit requests come next, then the first-run resolution, where biometrics
// is the primary factor and the passcode is its fallback — so the user is
// never asked to set up both.
//
// Local auth is mandatory: it is what gates the wallet's secrets. With no
// method enabled there is always a setup step, so it cannot be declined.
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

  if (isLocalAuthConfigured) return null

  // `NotSet` for biometrics only occurs on a device that has them enrolled.
  // Otherwise biometrics are unavailable or were turned down in favour of a
  // passcode, which then becomes the required method.
  return biometricStatus === BiometricStatuses.NotSet
    ? UserActionsInLocalAuth.NeedToEnableBiometrics
    : UserActionsInLocalAuth.NeedToEnablePasscode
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
        setBiometricAuthTypes: (biometricAuthTypes: AuthenticationType[]) =>
          setState({ biometricAuthTypes }),
        setLockStatus: (lockStatus: AppLockStatuses) => setState({ lockStatus }),
        setLockState: (lockState: { lockStatus: AppLockStatuses } & AttemptState) =>
          setState(lockState),
        // The attempt counter alone, leaving the lock status as it is.
        setAttemptState: (attemptState: AttemptState) => setState(attemptState),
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

async function checkBiometricStatus() {
  const { biometricStatus, setBiometricStatus } = useLocalAuthStore.getState()

  // Respect the user's explicit opt-out — never override Disabled.
  if (biometricStatus === BiometricStatuses.Disabled) return

  const rawStatus = await getRawBiometricStatus()

  if (biometricStatus !== BiometricStatuses.Enabled) {
    setBiometricStatus(rawStatus)
    return
  }

  if (rawStatus === BiometricStatuses.NotSet) return

  // The user turned biometrics off for the app, or removed them from the phone.
  // As the only method they stay enabled: dropping them would offer a new
  // passcode to whoever holds the phone, while the system prompt asks for the
  // phone's own. Without a phone passcode nothing is left to ask for, and
  // removing that one already took knowing it.
  const isOnlyMethod = useLocalAuthStore.getState().passcodeStatus !== PasscodeStatuses.Enabled
  if (isOnlyMethod && (await getEnrolledLevelAsync()) !== SecurityLevel.NONE) return

  setBiometricStatus(rawStatus)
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
    // Due at the deadline itself, the moment the countdown ends.
    if (lockDeadline !== null && lockDeadline <= Date.now()) {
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

      setLockState({
        lockStatus: AppLockStatuses.Locked,
        ...getFailedAttemptState(attemptsLeft, failedAttempts),
      })
      return false
    },
    [attemptsLeft, failedAttempts, setLockState],
  )
}

// Turning biometrics down. Local auth stays mandatory, so without an enabled
// passcode this leads to the passcode setup rather than out of local auth.
const useSkipBiometricsSetup = () => useLocalAuthStore(state => state.disableBiometrics)

const useTryUnlockWithBiometrics = () => {
  const setLockState = useLocalAuthStore(state => state.setLockState)

  return useCallback(
    async (promptMessage: string): Promise<BiometricAuthResults> => {
      const result = await promptBiometrics(promptMessage)

      if (result === BiometricAuthResults.Succeeded) setLockState(UNLOCKED_STATE)
      // The phone may have nothing left to ask for: a retry would fail forever.
      if (result === BiometricAuthResults.Failed) await checkBiometricStatus()

      return result
    },
    [setLockState],
  )
}

// ─── Commands ─────────────────────────────────────────────────────────────────

/** Requires local auth again; the wallet session locks alongside (wallet-session store). */
function lockLocalAuth() {
  useLocalAuthStore.getState().setLockStatus(AppLockStatuses.Locked)
}

/**
 * Checks the passcode before a sensitive action. A wrong one counts toward the
 * lockscreen's attempts and lockout, a right one resets them, and neither
 * touches the lock status: confirming never locks or unlocks the app.
 *
 * Throws when no passcode is stored (see `verifyPasscode`); that is not an attempt.
 */
async function confirmWithPasscode(value: string): Promise<boolean> {
  const isCorrect = await verifyPasscode(value)
  // Read after the slow derivation, so an attempt made meanwhile is not lost.
  const { attemptsLeft, failedAttempts, setAttemptState } = useLocalAuthStore.getState()

  setAttemptState(
    isCorrect ? INITIAL_ATTEMPT_STATE : getFailedAttemptState(attemptsLeft, failedAttempts),
  )

  return isCorrect
}

/**
 * The system biometric prompt before a sensitive action. Success resets the
 * passcode attempts, as a biometric unlock does; the lock status stays as it is.
 */
async function confirmWithBiometrics(promptMessage: string): Promise<BiometricAuthResults> {
  const result = await promptBiometrics(promptMessage)

  if (result === BiometricAuthResults.Succeeded) {
    useLocalAuthStore.getState().setAttemptState(INITIAL_ATTEMPT_STATE)
  }

  return result
}

/** Forgets the passcode, the configured methods and the failed-attempt state. */
async function resetLocalAuth() {
  // The store resets first: a failed keystore delete must not leave the
  // passcode marked enabled behind an erased wallet.
  const state = useLocalAuthStore.getState()
  state.resetStore()

  await clearStoredPasscode()

  // Init runs once per process, so nothing else re-probes after a reset.
  // Leaving resetStore's NotSet in place would offer the biometrics setup
  // screen on a device that has none.
  state.setBiometricStatus(await getRawBiometricStatus())
}

// ─── Lifecycle ────────────────────────────────────────────────────────────────

/**
 * Brings the hydrated store up to date with the device: the biometric
 * hardware and enrollment, the supported methods, and an expired lockout.
 * Runs once per process, after hydration.
 */
async function initLocalAuth() {
  await checkBiometricStatus()

  const { setBiometricAuthTypes } = useLocalAuthStore.getState()
  setBiometricAuthTypes(await supportedAuthenticationTypesAsync())

  // Read after the awaits, as the lockout may have changed meanwhile.
  const { lockDeadline, resetLockDeadline } = useLocalAuthStore.getState()
  if (lockDeadline !== null && lockDeadline <= Date.now()) resetLockDeadline()
}

// ─── Routing ──────────────────────────────────────────────────────────────────

/** The local-auth step the user owes right now, read outside React; null once it has passed. */
function getCurrentLocalAuthAction(): UserActionsInLocalAuth | null {
  const { passcodeStatus, biometricStatus, lockStatus, setupRequest } = useLocalAuthStore.getState()

  return getLocalAuthAction(
    passcodeStatus,
    biometricStatus,
    lockStatus === AppLockStatuses.Unlocked,
    setupRequest,
  )
}

const useCurrentLocalAuthAction = (): UserActionsInLocalAuth | null => {
  const passcodeStatus = useLocalAuthStore(state => state.passcodeStatus)
  const biometricStatus = useLocalAuthStore(state => state.biometricStatus)
  const setupRequest = useLocalAuthStore(state => state.setupRequest)
  const isUnlocked = useIsUnlocked()

  return getLocalAuthAction(passcodeStatus, biometricStatus, isUnlocked, setupRequest)
}

// ─── Public API ───────────────────────────────────────────────────────────────

export const localAuthStore = {
  useLocalAuthStore,

  useEnableBiometrics,
  useSetPasscode,
  useDisablePasscode,
  useSkipBiometricsSetup,
  useTryUnlockWithPasscode,
  useTryUnlockWithBiometrics,

  lockLocalAuth,
  resetLocalAuth,
  confirmWithPasscode,
  confirmWithBiometrics,

  initLocalAuth,
  useCheckLockDeadline,

  useCurrentLocalAuthAction,
  getCurrentLocalAuthAction,
}
