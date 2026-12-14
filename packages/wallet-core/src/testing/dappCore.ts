import { AccountRegistry } from '../accounts/account-registry/AccountRegistry'
import type { AccountModelState } from '../accounts/account-registry/model/account-model'
import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import {
  DAPP_CONNECT_CONFIRMATION_KIND,
  type DappConnectResult,
} from '../dapps/connectConfirmation'
import type {
  DappChainFamily,
  DappFamilyCall,
  DappMethodDescriptor,
  DappRequester,
  DappSessionNotice,
} from '../dapps/contract'
import { createDappAuthorization } from '../dapps/createDappAuthorization'
import { createDappFamilies } from '../dapps/dappFamilies'
import { createDappSessions } from '../dapps/dappSessions'
import { createDappSessionStore } from '../dapps/dappSessionStore'
import type { WalletEventName } from '../ports'
import { createWalletEvents } from '../shared/createWalletEvents'
import { hasKind, isRecord } from '../shared/guards'
import type { ConfirmationRequest } from '../wallet-rpc/confirmation'
import { createManualClock } from './memoryPorts'

/** A chain family double: answers every call with `{ method }` and records it. Tests only. */
export type TestFamily = DappChainFamily & { calls: DappFamilyCall[] }

export function createTestFamily(input: {
  id: string
  chains: Record<string, string>
  methods: readonly DappMethodDescriptor[]
  addedChain?: { chainId: string; name: string }
}): TestFamily {
  const calls: DappFamilyCall[] = []
  const chains = { ...input.chains }

  return {
    calls,
    dispatch: async call => {
      calls.push(call)

      return { method: call.method }
    },
    events: ['accountsChanged', 'chainChanged', `${input.id}_changed`],
    followUpEvents: (change, chainId) => [
      { data: { chainId, change }, name: `${input.id}_changed` },
    ],
    id: input.id,
    methods: input.methods,
    namespaces: ['bip122'],
    parseSwitchChain: (_method, params) => {
      if (!isRecord(params) || typeof params.chainId !== 'string') {
        throw new Error('chainId must be a string')
      }

      return params.chainId
    },
    prepareChainAddition: async ({ params, requester }) => {
      const added = input.addedChain

      if (!added || !isRecord(params) || params.name !== added.name) {
        throw new Error('The proposal is not readable.')
      }

      return {
        commit: async () => {
          chains[added.chainId] = added.name

          return added
        },
        confirmation: { kind: `${input.id}.addChain`, requester },
      }
    },
    resolveAccounts: async ({ accountGroupIds, chainId, origin }) =>
      accountGroupIds.map(id => `${chainId}:${id}@${origin}`),
    resolveChain: async chainId => {
      const name = chains[chainId]

      return name === undefined ? null : { name }
    },
  }
}

export const TEST_TRANSPORT = 'test-transport'
export const TEST_ORIGIN = 'https://app.example.org'
export const TEST_REQUESTER: DappRequester = {
  iconUrl: 'https://app.example.org/icon.png',
  name: 'Example',
  origin: TEST_ORIGIN,
  verification: 'verified',
}

type Answer = (request: ConfirmationRequest) => { approved: boolean; result?: unknown }

/** The dApp core over an in-memory account model with two account groups. Tests only. */
export function createTestDappCore(
  families: readonly DappChainFamily[],
  options: { waitForUnlock?: () => Promise<void> } = {},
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
    .map(group => group.id)
  const events = createWalletEvents()
  const appEvents: WalletEventName[] = []
  const notices: DappSessionNotice[] = []
  const asked: ConfirmationRequest[] = []
  const writes: AccountModelState[] = []
  const warnings: unknown[] = []
  let heldWrites: Promise<void> | null = null
  // The model as it was at the last lock, for the next unlock.
  let vaulted: AccountModelState = unlockedModel

  events.on('wallet_sessionChanged', () => appEvents.push('wallet_sessionChanged'))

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

  const dappFamilies = createDappFamilies(families)
  const sessions = createDappSessionStore({
    clock,
    events,
    families: dappFamilies,
    getAccountModel: () => state.model,
    logger: { warn: (_message: string, context?: unknown) => warnings.push(context) },
    registry,
    updateAccountModel: async update => {
      await heldWrites

      if (!state.model) throw new Error('locked')

      state.model = update(state.model)
      writes.push(state.model)

      return state.model
    },
  })
  const authorization = createDappAuthorization({
    clock,
    confirm: async <T>(request: ConfirmationRequest) => {
      asked.push(request)

      return answer(request) as { approved: boolean; result?: T }
    },
    families: dappFamilies,
    registry,
    sessions,
    waitForUnlock: options.waitForUnlock ?? (async () => {}),
  })
  const dappSessions = createDappSessions({ families: dappFamilies, registry, sessions })

  authorization.subscribe(notice => notices.push(notice))

  const sessionRef = (id = 'topic-1') => ({ id, transport: TEST_TRANSPORT })

  return {
    accountGroupIds: accountGroupIds as [AccountGroupId, AccountGroupId],
    appEvents,
    asked,
    authorization,
    clock,
    dappSessions,
    events,
    notices,
    sessionRef,
    state,
    warnings,
    writes,
    /** Creates and commits a session for `chains` with `methods` requested on each. */
    connect: async (
      chains: Record<string, string[]>,
      { requester = TEST_REQUESTER, topic = 'topic-1' } = {},
    ) => {
      const pending = await authorization.createSession({
        params: {
          requiredScopes: Object.fromEntries(
            Object.entries(chains).map(([chainId, methods]) => [
              chainId,
              { methods, notifications: [] },
            ]),
          ),
        },
        requester,
        transport: TEST_TRANSPORT,
      })

      await pending.commit(topic)

      return pending
    },
    invoke: (
      chainId: string,
      method: string,
      { origin = TEST_ORIGIN, params = undefined as unknown, topic = 'topic-1' } = {},
    ) =>
      authorization.invokeMethod({
        chainId,
        request: { method, params },
        requester: { ...TEST_REQUESTER, origin },
        session: sessionRef(topic),
      }),
    /** Holds every account-model write until the returned release function runs. */
    holdWrites: () => {
      const { promise, resolve } = Promise.withResolvers<void>()

      heldWrites = promise

      return () => {
        heldWrites = null
        resolve()
      }
    },
    lock: () => {
      vaulted = state.model ?? vaulted
      state.model = null
      events.emit('accountsChanged', { cause: 'lock' })
    },
    unlock: () => {
      state.model = vaulted
      events.emit('accountsChanged', { cause: 'unlock' })
    },
    setAnswer: (next: Answer) => {
      answer = next
    },
    storedSessions: () => Object.values(state.model?.dappSessions ?? {}),
  }
}

/** Lets the wallet-event listeners' async work settle. Tests only. */
export function settle(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>()

  setTimeout(resolve, 0)

  return promise
}
