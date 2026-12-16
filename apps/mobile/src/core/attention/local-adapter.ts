import { type ActiveConfirmation, type DappRequester, hostOf } from '@repo/wallet-core'
import * as Notifications from 'expo-notifications'
import { AppState } from 'react-native'

import i18n from '@/core/localization'
import { logger } from '@/core/logging'
import { walletCore } from '@/core/wallet'

import { DAPP_REQUESTS_CHANNEL_ID, ensureDappRequestsChannel } from './channel'

const log = logger.child({ module: 'attention' })

type Failure = 'not-permitted' | 'present-failed' | 'dismiss-failed'

type Content = { title: string; body: string }

/**
 * What waits for the person: the confirmation on screen (by its id) or a dapp request waiting for
 * an unlock (by its requester, the same object for as long as it waits).
 */
type WaitingKey = string | DappRequester

type Runtime = {
  /** What waited at the last change; only what is new since is announced. */
  waiting: ReadonlySet<WaitingKey>
  /**
   * Waiting item → its notification's id, for withdrawing one; null while the notification is
   * being presented. An item missing from here is no longer to be presented.
   */
  presented: Map<WaitingKey, string | null>
  /** Set once started. */
  hasStarted: boolean
  /** Each kind of failure is logged once per process. */
  warned: Set<Failure>
}

// One runtime per JS context: a Fast Refresh re-runs this module, and a second
// subscription would dismiss twice and lose track of what it presented.
const RUNTIME_KEY = Symbol.for('lightspear.attention.local')
const runtimeHolder = globalThis as typeof globalThis & { [RUNTIME_KEY]?: Runtime }
const runtime = (runtimeHolder[RUNTIME_KEY] ??= {
  waiting: new Set(),
  presented: new Map(),
  hasStarted: false,
  warned: new Set(),
})

function warnOnce(failure: Failure, message: string, error?: unknown) {
  if (runtime.warned.has(failure)) return

  runtime.warned.add(failure)
  log.warn(message, error === undefined ? undefined : { error })
}

function dismiss(notificationId: string) {
  Notifications.dismissNotificationAsync(notificationId).catch((error: unknown) =>
    warnOnce('dismiss-failed', 'Dismissing a notification failed', error),
  )
}

// The app posts only these local notifications, so every one shown is stale
// once the app shows the request itself, a killed process's included.
function dismissAll() {
  runtime.presented.clear()
  Notifications.dismissAllNotificationsAsync().catch((error: unknown) =>
    warnOnce('dismiss-failed', 'Dismissing the notifications failed', error),
  )
}

/**
 * The dapp as the lock screen may name it, which shows no verification state: the domain
 * WalletConnect Verify attested (`VALID`, and `INVALID`, whose attested domain is the real one even
 * though its claim differs), or else the domain the dapp claims, said to be unverified.
 */
function dappOf(requester: DappRequester): { host: string; isVerified: boolean } {
  const { validation, origin } = requester.verified

  if (validation !== 'UNKNOWN') {
    return { host: hostOf(origin) ?? origin, isVerified: true }
  }

  return {
    host:
      hostOf(requester.metadata.url) || requester.metadata.name.trim() || i18n.t('Unknown dapp'),
    isVerified: false,
  }
}

function confirmationContent(requester: DappRequester | undefined): Content {
  const title = i18n.t('Confirmation needed')

  if (requester === undefined) {
    return { title, body: i18n.t('Your wallet is asking for your confirmation.') }
  }

  const { host: dapp, isVerified } = dappOf(requester)

  return {
    title,
    body: isVerified
      ? i18n.t('{{dapp}} is asking for your confirmation.', { dapp })
      : i18n.t('An unverified dapp claiming {{dapp}} is asking for your confirmation.', { dapp }),
  }
}

function awaitingUnlockContent(requester: DappRequester): Content {
  const { host: dapp, isVerified } = dappOf(requester)

  return {
    title: i18n.t('Request waiting'),
    body: isVerified
      ? i18n.t('{{dapp}} is waiting. Unlock your wallet to answer.', { dapp })
      : i18n.t('An unverified dapp claiming {{dapp}} is waiting. Unlock your wallet to answer.', {
          dapp,
        }),
  }
}

function requesterOf(active: ActiveConfirmation): DappRequester | undefined {
  return active.stage === 'preparing' ? (active.requester ?? undefined) : active.request.requester
}

async function present(key: WaitingKey, content: Content) {
  runtime.presented.set(key, null)

  let notificationId: string

  try {
    await ensureDappRequestsChannel()

    const { granted } = await Notifications.getPermissionsAsync()

    // Gone, or the app came to the foreground, meanwhile.
    if (!runtime.presented.has(key)) return

    if (!granted) {
      runtime.presented.delete(key)
      warnOnce('not-permitted', 'Notifications are not permitted; waiting requests go unannounced')
      return
    }

    notificationId = await Notifications.scheduleNotificationAsync({
      content,
      // At once (the `null` trigger), on the dapp request channel on Android.
      trigger: { channelId: DAPP_REQUESTS_CHANNEL_ID },
    })
  } catch (error) {
    runtime.presented.delete(key)
    warnOnce('present-failed', 'Presenting a notification failed', error)
    return
  }

  // Gone, or the app came to the foreground, while it was being scheduled.
  if (!runtime.presented.has(key)) {
    Notifications.cancelScheduledNotificationAsync(notificationId).catch((error: unknown) =>
      warnOnce('dismiss-failed', 'Cancelling a notification failed', error),
    )
    dismiss(notificationId)
    return
  }

  runtime.presented.set(key, notificationId)
}

/** Announces what became waiting in the background and withdraws what no longer waits. */
function sync() {
  const { confirmations } = walletCore
  const active = confirmations.getActive()
  const current = new Map<WaitingKey, () => Content>()

  if (active !== null) current.set(active.id, () => confirmationContent(requesterOf(active)))
  for (const requester of confirmations.getAwaitingUnlock()) {
    current.set(requester, () => awaitingUnlockContent(requester))
  }

  for (const [key, notificationId] of runtime.presented) {
    if (current.has(key)) continue

    runtime.presented.delete(key)
    if (notificationId) dismiss(notificationId)
  }

  // In the foreground the dapp request page or the lockscreen already shows it.
  if (AppState.currentState !== 'active') {
    for (const [key, content] of current) {
      if (!runtime.waiting.has(key)) void present(key, content())
    }
  }

  runtime.waiting = new Set(current.keys())
}

/**
 * Tells the person about what waits for them with a local notification while the app is in the
 * background, for as long as the OS keeps it running: the confirmation the core puts on screen
 * and the dapp requests that wait for an unlock.
 */
export const localAttention = {
  /** Once per process: foreground notices stay hidden, and a return to the foreground clears them. */
  start() {
    if (runtime.hasStarted) return

    runtime.hasStarted = true
    // A notice that arrives while the app is active is already on screen as the request itself.
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: false,
        shouldSetBadge: false,
        shouldShowBanner: false,
        shouldShowList: false,
      }),
    })
    dismissAll()
    walletCore.confirmations.subscribe(sync)
    sync()
    AppState.addEventListener('change', next => {
      if (next === 'active') dismissAll()
    })
  },
}
