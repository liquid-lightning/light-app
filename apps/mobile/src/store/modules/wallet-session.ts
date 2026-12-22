import {
  keyManagerSecretMaterial,
  type WalletSessionCreateInput,
  type WalletSessionStatus,
} from '@repo/wallet-core'
import { useSyncExternalStore } from 'react'
import { AppState } from 'react-native'

import { walletCore } from '@/core/wallet'

import { localAuthStore } from './local-auth'

const { session } = walletCore

// Every way the session locks (manual lock, auto-lock, reset) also requires
// local auth again, in the same synchronous notification: were it a step later,
// one render would see local auth passed and a locked session, and the gate
// would reopen the wallet without asking.
session.onLocked(localAuthStore.lockLocalAuth)

type WalletSessionSnapshot = Pick<WalletSessionStatus, 'hasVault' | 'isUnlocked'>

// useSyncExternalStore needs a stable snapshot: the session builds a new status
// object on every read, so the previous one is returned while nothing changed.
let snapshot: WalletSessionSnapshot = { hasVault: false, isUnlocked: false }

function getSnapshot(): WalletSessionSnapshot {
  const { hasVault, isUnlocked } = session.getStatus()

  if (hasVault !== snapshot.hasVault || isUnlocked !== snapshot.isUnlocked) {
    snapshot = { hasVault, isUnlocked }
  }

  return snapshot
}

function subscribe(onChange: () => void) {
  const offUnlocked = session.onUnlocked(onChange)
  const offLocked = session.onLocked(onChange)

  return () => {
    offUnlocked()
    offLocked()
  }
}

/** Whether a wallet exists on this device and whether its session is unlocked. */
const useStatus = () => useSyncExternalStore(subscribe, getSnapshot)

// The wallet onboarding produced, held in memory until local auth is set up:
// only then is it stored, so a stored wallet always has local auth. An app
// killed before that keeps nothing, and onboarding starts over. The phrase
// stays out of reactive state; only whether one is held is observable.
let pendingWallet: WalletSessionCreateInput | null = null
const pendingWalletListeners = new Set<() => void>()

function setPendingWallet(next: WalletSessionCreateInput | null) {
  pendingWallet = next
  for (const listener of pendingWalletListeners) listener()
}

function subscribePendingWallet(onChange: () => void) {
  pendingWalletListeners.add(onChange)

  return () => {
    pendingWalletListeners.delete(onChange)
  }
}

/** Whether onboarding produced a wallet that is not stored yet. */
const useHasPendingWallet = () =>
  useSyncExternalStore(subscribePendingWallet, () => pendingWallet !== null)

/**
 * Holds the wallet for a recovery phrase until local auth is set up. Each call
 * is a new creation request with its own idempotency key.
 */
function stagePendingWallet(phrase: string) {
  setPendingWallet({
    seedMaterial: keyManagerSecretMaterial.normalizeMnemonic(phrase),
    idempotencyKey: globalThis.crypto.randomUUID(),
  })
}

/**
 * Stores the pending wallet and opens its session; runs once local auth is set
 * up. Repeated calls share one creation through the request's idempotency key.
 */
async function commitPendingWallet() {
  if (!pendingWallet) throw new Error('No pending wallet to store')

  const status = await session.create(pendingWallet)

  setPendingWallet(null)

  return status
}

/** Opens the stored wallet's session once local auth has passed. */
function unlock() {
  return session.unlock()
}

/**
 * Whether local auth has just passed for a wallet whose session is not open:
 * the moment to store the pending wallet or unlock the stored one. Read
 * outside React, so a local-auth handler can ask right after it succeeded.
 */
function isOpenDue() {
  const { hasVault, isUnlocked } = session.getStatus()

  return (
    (hasVault || pendingWallet !== null) &&
    !isUnlocked &&
    localAuthStore.getCurrentLocalAuthAction() === null
  )
}

// The session stores the setting without announcing changes; every write goes
// through `setAutoLockMinutes`, which tells the readers.
const autoLockListeners = new Set<() => void>()

function subscribeAutoLock(onChange: () => void) {
  autoLockListeners.add(onChange)

  return () => {
    autoLockListeners.delete(onChange)
  }
}

const getAutoLockMinutes = () => session.getAutoLockMinutes()

/** The auto-lock setting, kept in sync for every reader. */
const useAutoLockMinutes = () => useSyncExternalStore(subscribeAutoLock, getAutoLockMinutes)

/** Stores the auto-lock setting. */
function setAutoLockMinutes(minutes: number) {
  session.setAutoLockMinutes(minutes)
  for (const listener of autoLockListeners) listener()
}

/** Locks the wallet session, which requires local auth again. */
function lock() {
  session.lock()
}

/**
 * Erases the wallet from this device (vault, data key) together with local auth,
 * which returns the app to onboarding. The funds stay on-chain.
 */
async function reset() {
  await session.reset()
  await localAuthStore.resetLocalAuth()
}

/**
 * Local auth set up for a wallet that was never stored (the app was killed
 * between the two) guards nothing: it is forgotten, so the next onboarding sets
 * it up again instead of asking for a method the user may not remember.
 */
async function forgetLocalAuthWithoutWallet() {
  if (session.getStatus().hasVault) return

  await localAuthStore.resetLocalAuth()
}

// Locks once the app has stayed in the background longer than the auto-lock
// setting. Leaving the foreground records the moment; coming back compares it.
// An OS prompt (biometrics) passes through `inactive` only briefly, so it never
// reaches the threshold and cannot loop the lockscreen.
//
// A session that never opened (local auth passed, the unlock failed) has
// nothing for onLocked to report, so going to the background re-locks local
// auth directly. Only `background`: a biometric prompt passes `inactive`.
//
// It watches the app for the whole process, as the lock it guards does, so it
// starts once rather than with a component.
let hasAutoLockStarted = false

const startAutoLock = () => {
  if (hasAutoLockStarted) return
  hasAutoLockStarted = true

  let previous = AppState.currentState

  AppState.addEventListener('change', next => {
    if (previous === 'active' && next !== 'active') session.touchActivity()

    if (next === 'background' && !session.getStatus().isUnlocked) {
      localAuthStore.lockLocalAuth()
    }

    if (previous !== 'active' && next === 'active') void session.enforceAutoLock()

    previous = next
  })
}

export const walletSessionStore = {
  useStatus,
  useHasPendingWallet,
  startAutoLock,
  stagePendingWallet,
  commitPendingWallet,
  unlock,
  isOpenDue,
  forgetLocalAuthWithoutWallet,
  useAutoLockMinutes,
  setAutoLockMinutes,
  lock,
  reset,
}
