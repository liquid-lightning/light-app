import { AccountRegistry } from '../accounts/account-registry/AccountRegistry'
import type { AccountModelState } from '../accounts/account-registry/model/account-model'
import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainRecord, ChainRecordOf } from '../chains/ChainRecord'
import type { ChainFamily } from '../chains/families'
import type { FamilyDapps } from '../chains/FamilyDapps'
import {
  type ConfirmationTimer,
  createConfirmationQueue,
} from '../confirmations/createConfirmationQueue'
import {
  DAPP_CONNECT_CONFIRMATION_KIND,
  type DappConnectResult,
} from '../dapps/connectConfirmation'
import type { DappNotification, DappRequestContext, DappRequester } from '../dapps/contract'
import { createDappProvider } from '../dapps/createDappProvider'
import { createDappChains } from '../dapps/dappChains'
import { createDappSessions } from '../dapps/dappSessions'
import { createDappSessionStore } from '../dapps/dappSessionStore'
import type { WalletEventName } from '../ports'
import { createWalletEvents } from '../shared/createWalletEvents'
import { hasKind } from '../shared/guards'
import type { ConfirmationRequest } from '../wallet-rpc/confirmation'
import { WalletRpcInvalidParamsError, WalletRpcUserRejectedError } from '../wallet-rpc/errors'
import { createManualClock } from './memoryPorts'

/** The method a test family fails with, as a method error. Tests only. */
export const TEST_FAILING_METHOD = 'fail'

type DispatchCall = Parameters<FamilyDapps<ChainFamily>['dispatch']>[0]

/** A chain family double serving dapps. Tests only. */
export type TestFamily<F extends ChainFamily> = {
  calls: DispatchCall[]
  dapps: FamilyDapps<F>
  id: F
  records: ChainRecordOf<F>[]
}

/** The family doubles a test dApp core serves, by family; a family left out serves no dapps. */
export type TestFamilies = { [F in ChainFamily]?: TestFamily<F> }

/** The CAIP-10 address a test family gives an account group. Tests only. */
export const testAddressOf = (accountGroupId: string): string => accountGroupId.replaceAll(':', '-')

/**
 * A family double: its accounts are `<chain>:<account group id>`; a read the session grants
 * runs at once, anything else asks; it sends `<id>_changed` after an account change that is not a
 * lock or unlock. Tests only.
 */
export function createTestFamily<F extends ChainFamily>(input: {
  id: F
  chains: Record<string, string>
  methods: string[]
  readMethods: string[]
  notifications?: string[]
}): TestFamily<F> {
  const calls: DispatchCall[] = []
  const changed = `${input.id}_changed`

  return {
    calls,
    dapps: {
      accountsOn: async (chain, accountGroupIds) =>
        accountGroupIds.map(id => `${chain.id}:${testAddressOf(id)}`),
      chainName: chain => `${chain.name} (${input.id})`,
      async dispatch(call) {
        calls.push(call)

        const { method } = call.request

        if (method === TEST_FAILING_METHOD) throw new WalletRpcInvalidParamsError('Bad params.')

        if (!(input.readMethods.includes(method) && call.context.authorization.isGranted(method))) {
          const decision = await call.context.confirm!({ method, title: method })

          if (!decision.approved) throw new WalletRpcUserRejectedError()
        }

        return { method }
      },
      methods: input.methods,
      notifications: input.notifications ?? ['accountsChanged', 'chainChanged', changed],
      notificationsAfter: (change, chainId) =>
        change.event === 'chainChanged'
          ? [{ method: 'chainChanged', params: chainId }]
          : [
              { method: 'accountsChanged', params: change.accounts },
              ...(change.cause ? [] : [{ method: changed, params: {} }]),
            ],
      readMethods: input.readMethods,
    },
    id: input.id,
    records: Object.entries(input.chains).map(([id, name]) => testChainRecord(input.id, id, name)),
  }
}

/** A chain of `family` named `name`; the doubles read no settings. Tests only. */
export function testChainRecord<F extends ChainFamily>(
  family: F,
  id: string,
  name: string,
): ChainRecordOf<F> {
  return { family, id, name, settings: {} as ChainRecordOf<F>['settings'] }
}

export const TEST_REQUESTER: DappRequester = {
  metadata: {
    icons: ['https://app.example.org/icon.png'],
    name: 'Example',
    url: 'https://app.example.org',
  },
  verified: { origin: 'https://app.example.org', validation: 'VALID' },
}

/** How the person answers a confirmation; `null` leaves it on screen. */
type Answer = (request: ConfirmationRequest) => { approved: boolean; result?: unknown } | null

const UNLOCK_TIMEOUT_MS = 1_000

/**
 * The dApp core over an in-memory account model with two account groups, the real confirmation
 * queue and `groups` as the families; `extraChains` are chains of families that serve no dapps.
 * Tests only.
 */
export function createTestDappCore(
  groups: TestFamilies,
  { extraChains = [] }: { extraChains?: ChainRecord[] } = {},
) {
  const clock = createManualClock()
  const registry = new AccountRegistry({ clock, crypto })
  const root = registry.createLocalRootAccountModel().accountModel
  const [walletId] = Object.values(root.accountGroups).map(group => group.walletId)

  if (!walletId) throw new Error('The root model has no wallet.')

  const unlockedModel = registry.createNextAccountGroup({
    accountModel: root,
    walletId,
  }).accountModel
  const state: { model: AccountModelState | null } = { model: unlockedModel }
  const accountGroupIds = Object.values(unlockedModel.accountGroups)
    .sort((left, right) => (left.groupIndex ?? 0) - (right.groupIndex ?? 0))
    .map(group => group.id) as [AccountGroupId, AccountGroupId]
  const events = createWalletEvents()
  const appEvents: WalletEventName[] = []
  const notifications: DappNotification[] = []
  const asked: ConfirmationRequest[] = []
  const lockedListeners = new Set<() => void>()
  const unlockedListeners = new Set<() => void>()
  const timers = new Set<{ at: number; callback: () => void }>()
  let vaulted: AccountModelState = unlockedModel

  events.on('dappSessionsUpdated', () => appEvents.push('dappSessionsUpdated'))

  let answer: Answer = request =>
    hasKind(request.data, DAPP_CONNECT_CONFIRMATION_KIND)
      ? {
          approved: true,
          result: {
            grantedAccountGroupIds: accountGroupIds,
            preApproved: {},
          } satisfies DappConnectResult,
        }
      : { approved: true }

  const timer: ConfirmationTimer = (callback, ms) => {
    const entry = { at: clock.now() + ms, callback }

    timers.add(entry)

    return () => {
      timers.delete(entry)
    }
  }
  const queue = createConfirmationQueue({
    crypto,
    isUnlocked: () => state.model !== null,
    session: {
      onLocked: listener => {
        lockedListeners.add(listener)

        return () => lockedListeners.delete(listener)
      },
      onUnlocked: listener => {
        unlockedListeners.add(listener)

        return () => unlockedListeners.delete(listener)
      },
      touchActivity: () => {},
    },
    timer,
    unlockTimeoutMs: UNLOCK_TIMEOUT_MS,
  })

  queue.confirmations.subscribe(() => {
    const active = queue.confirmations.getActive()

    if (active?.stage !== 'review' || asked.includes(active.request)) return

    asked.push(active.request)

    const decision = answer(active.request)

    if (decision) queue.confirmations.respond(active.id, decision)
  })

  const chains = createDappChains({
    families: {
      bitcoin: { dapps: groups.bitcoin?.dapps },
      liquid: { dapps: groups.liquid?.dapps },
    },
    listChains: async () => {
      if (!state.model) throw new Error('locked')

      return [...(groups.liquid?.records ?? []), ...(groups.bitcoin?.records ?? []), ...extraChains]
    },
  })
  const sessions = createDappSessionStore({
    chains,
    clock,
    events,
    getAccountModel: () => state.model,
    logger: { warn: () => {} },
    registry,
    updateAccountModel: async update => {
      if (!state.model) throw new Error('locked')

      state.model = update(state.model)

      return state.model
    },
  })
  const provider = createDappProvider({
    chains,
    clock,
    confirm: queue.confirm,
    registry,
    sessions,
    waitForUnlock: queue.waitForUnlock,
  })
  const dappSessions = createDappSessions({ chains, registry, sessions })

  provider.subscribe(notification => notifications.push(notification))

  return {
    accountGroupIds,
    appEvents,
    asked,
    clock,
    confirmations: queue.confirmations,
    dappSessions,
    events,
    notifications,
    provider,
    registry,
    state,
    /** Asks for a session over chain-keyed scopes, each with `methods` and `notifications`. */
    connect: (
      scopes: Record<
        string,
        { methods: string[]; notifications?: string[]; references?: string[] }
      >,
      context: DappRequestContext = { requester: TEST_REQUESTER },
    ) =>
      provider.request(
        {
          method: 'wallet_createSession',
          params: {
            scopes: Object.fromEntries(
              Object.entries(scopes).map(([key, scope]) => [key, { notifications: [], ...scope }]),
            ),
          },
        },
        context,
      ),
    invoke: (
      sessionId: string,
      chainId: string,
      method: string,
      context: DappRequestContext = {},
    ) =>
      provider.request(
        {
          method: 'wallet_invokeMethod',
          params: { chainId, request: { method, params: {} }, sessionId },
        },
        context,
      ),
    lock: () => {
      vaulted = state.model ?? vaulted
      state.model = null
      for (const listener of [...lockedListeners]) listener()
      events.emit('accountsChanged', { cause: 'lock' })
    },
    unlock: () => {
      state.model = vaulted
      for (const listener of [...unlockedListeners]) listener()
      events.emit('accountsChanged', { cause: 'unlock' })
    },
    /** Moves the clock and fires the timers due by then. */
    advance: (ms: number) => {
      clock.advance(ms)

      for (const entry of [...timers]) {
        if (entry.at <= clock.now()) {
          timers.delete(entry)
          entry.callback()
        }
      }
    },
    setAnswer: (next: Answer) => {
      answer = next
    },
    storedSessions: () => Object.values(state.model?.dappSessions ?? {}),
    unlockTimeoutMs: UNLOCK_TIMEOUT_MS,
  }
}

/** Lets the wallet-event listeners' async work settle. Tests only. */
export function settle(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>()

  setTimeout(resolve, 0)

  return promise
}
