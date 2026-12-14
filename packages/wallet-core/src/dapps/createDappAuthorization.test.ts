import { expect, test } from 'bun:test'

import { AccountRegistry } from '../accounts/account-registry/AccountRegistry'
import type { AccountModelState } from '../accounts/account-registry/model/account-model'
import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import { JETTY_METHOD_POLICY_PROPERTY } from '../caip25'
import type { WalletEventName } from '../ports'
import { createManualClock } from '../testing/memoryPorts'
import { rejectionOf } from '../testing/rejection'
import type { ConfirmationRequest } from '../wallet-rpc/confirmation'
import { type DappConnectResult, isDappConnectConfirmationData } from './connectConfirmation'
import {
  createDappAuthorization,
  DAPP_SESSION_TTL_MS,
  type DappAuthorizationDependencies,
} from './createDappAuthorization'

const CHAIN = 'liquid:testnet'
const ORIGIN = 'https://example.org'
const READ = 'getBalance'
const SIGN = 'signPset'

function setup(overrides: Partial<DappAuthorizationDependencies> = {}) {
  const clock = createManualClock()
  const registry = new AccountRegistry({ clock, crypto })
  const state: { model: AccountModelState | null } = {
    model: registry.createLocalRootAccountModel().accountModel,
  }
  const asked: ConfirmationRequest[] = []
  const dispatched: { grantedMethods: Record<string, boolean>; method: string }[] = []
  const emitted: WalletEventName[] = []
  let answer: (request: ConfirmationRequest) => { approved: boolean; result?: unknown } = () => ({
    approved: true,
    result: {
      grantedAccountGroupIds: groupIds(state.model),
      grantedMethods: [READ, SIGN],
    } satisfies DappConnectResult,
  })
  const authorization = createDappAuthorization({
    clock,
    confirm: async <T>(request: ConfirmationRequest) => {
      asked.push(request)

      return answer(request) as { approved: boolean; result?: T }
    },
    dispatch: async ({ grantedMethods, method }) => {
      dispatched.push({ grantedMethods, method })

      return { method }
    },
    events: { emit: event => emitted.push(event) },
    getAccountModel: () => state.model,
    logger: { warn() {} },
    registry,
    resolveSupportedScope: () => ({ chains: [CHAIN], events: [], methods: [READ, SIGN] }),
    sessionTtlMs: DAPP_SESSION_TTL_MS,
    updateAccountModel: async update => {
      if (!state.model) throw new Error('locked')

      state.model = update(state.model)

      return state.model
    },
    waitForUnlock: async () => {},
    ...overrides,
  })
  const connect = () =>
    authorization.createSession({
      origin: ORIGIN,
      params: { requiredScopes: { [CHAIN]: { methods: [READ, SIGN], notifications: [] } } },
    })
  const invoke = (method: string, scope = CHAIN, origin: string | null = ORIGIN) =>
    authorization.invokeMethod({ origin, params: { request: { method }, scope } })

  return {
    asked,
    authorization,
    clock,
    connect,
    dispatched,
    emitted,
    invoke,
    setAnswer: (next: typeof answer) => {
      answer = next
    },
    state,
  }
}

test('locked requests wait for unlock, then reject without approval or dispatch if it is dismissed, and locked reads reject without waiting', async () => {
  let unlockWaits = 0
  const { asked, authorization, dispatched, invoke, state } = setup({
    waitForUnlock: async () => {
      unlockWaits++
    },
  })

  state.model = null

  const requests = [
    () => invoke('signMessage'),
    () => authorization.createSession({ origin: ORIGIN, params: {} }),
    () => authorization.addChain({ origin: ORIGIN, params: { chainId: CHAIN } }),
    () => authorization.switchChain({ origin: ORIGIN, params: { chainId: CHAIN } }),
  ]

  for (const request of requests) {
    expect(await rejectionOf(request())).toMatchObject({ code: 4900 })
  }

  expect({ asked: asked.length, dispatched: dispatched.length }).toEqual({
    asked: 0,
    dispatched: 0,
  })
  expect(unlockWaits).toBe(requests.length)
  expect(authorization.getSession({ origin: ORIGIN })).toEqual({ sessionScopes: {} })

  expect(await rejectionOf(invoke(READ))).toMatchObject({ code: 4900 })
  expect(unlockWaits).toBe(requests.length)
})

test('connecting asks once with every connectable account, and grants the chosen accounts and silent reads only', async () => {
  const { asked, authorization, clock, connect, state } = setup()
  const [accountGroupId] = groupIds(state.model)

  const session = await connect()
  const data = asked[0]?.data

  expect(asked).toHaveLength(1)
  expect(asked[0]?.requester).toEqual({ origin: ORIGIN })
  expect(isDappConnectConfirmationData(data) && data.accounts).toEqual([
    { id: accountGroupId, isConnected: false, isCurrent: true, name: expect.any(String) },
  ])
  expect(session.scopedProperties?.[CHAIN]?.[JETTY_METHOD_POLICY_PROPERTY]).toEqual({
    [READ]: true,
    [SIGN]: false,
  })
  expect(session.sessionScopes[CHAIN]?.methods).toEqual([READ, SIGN])

  const [stored] = Object.values(state.model?.dappSessions ?? {})

  expect(stored?.scope.accountGroupIds).toEqual([accountGroupId])
  expect(stored?.expiresAt).toBe(clock.now() + DAPP_SESSION_TTL_MS)
  expect(authorization.getSession({ origin: ORIGIN }).sessionScopes[CHAIN]).toBeDefined()
})

test('a reconnect shows the accounts already connected', async () => {
  const { asked, connect } = setup()

  await connect()
  await connect()

  const data = asked[1]?.data

  expect(isDappConnectConfirmationData(data) && data.accounts.map(a => a.isConnected)).toEqual([
    true,
  ])
})

test('a rejected connection grants nothing', async () => {
  const { connect, setAnswer, state } = setup()

  setAnswer(() => ({ approved: false }))

  expect(await rejectionOf(connect())).toMatchObject({ code: 4001 })
  expect(state.model?.dappSessions).toEqual({})
})

test('a method call needs a session covering its scope and method', async () => {
  const { connect, dispatched, invoke } = setup()

  expect(await rejectionOf(invoke(READ))).toMatchObject({ code: 4100 })
  expect(await rejectionOf(invoke(READ, CHAIN, null))).toMatchObject({ code: 4100 })

  await connect()

  expect(await rejectionOf(invoke(READ, 'liquid:mainnet'))).toMatchObject({ code: 4100 })
  expect(await rejectionOf(invoke('signMessage'))).toMatchObject({ code: 4100 })
  expect(await rejectionOf(invoke(READ, ''))).toMatchObject({ code: -32602 })
  expect(dispatched).toEqual([])
})

test('a pre-approved read runs without asking', async () => {
  const { asked, connect, dispatched, invoke } = setup()

  await connect()
  const askedBefore = asked.length

  expect(await invoke(READ)).toEqual({ method: READ })
  expect(asked).toHaveLength(askedBefore)
  expect(dispatched).toEqual([{ grantedMethods: { [READ]: true, [SIGN]: false }, method: READ }])
})

test('an approval grants no-prompt use of reads only, and a stored grant to sign or spend is never honoured', async () => {
  const { connect, dispatched, invoke, state } = setup()

  await connect()

  state.model = grantingEverything(state.model as AccountModelState)
  await invoke(SIGN)

  expect(dispatched).toEqual([{ grantedMethods: { [READ]: true, [SIGN]: false }, method: SIGN }])
})

test('an expired session no longer authorizes', async () => {
  const { clock, connect, invoke } = setup()

  await connect()
  clock.advance(DAPP_SESSION_TTL_MS)

  expect(await rejectionOf(invoke(READ))).toMatchObject({ code: 4100 })
})

test('revoking a session removes it and tells connected dapps', async () => {
  const { authorization, connect, emitted, state } = setup()

  expect(await authorization.revokeSession({ origin: ORIGIN })).toEqual({ revoked: false })

  await connect()

  expect(await authorization.revokeSession({ origin: ORIGIN })).toEqual({ revoked: true })
  expect(state.model?.dappSessions).toEqual({})
  expect(emitted).toEqual(['wallet_sessionChanged'])
})

test('only a connected dapp may ask to add a network', async () => {
  let prepared = 0
  const { asked, authorization, connect } = setup({
    prepareChainAddition: async () => {
      prepared++

      return {
        backendUrl: 'https://esplora.example.org',
        commit: async () => 'liquid:custom',
        name: 'Dapp regtest',
        network: 'regtest',
        waterfalls: false,
      }
    },
  })
  const addChain = () => authorization.addChain({ origin: ORIGIN, params: {} })

  expect(await rejectionOf(addChain())).toMatchObject({ code: 4100 })
  expect({ asked: asked.length, prepared }).toEqual({ asked: 0, prepared: 0 })

  await connect()

  expect(await addChain()).toEqual({ chainId: 'liquid:custom' })
  expect(asked.at(-1)?.data).toMatchObject({
    kind: 'dappAddChain',
    name: 'Dapp regtest',
    origin: ORIGIN,
  })
})

test('an unreadable network proposal is refused with its parse error as the cause', async () => {
  const parseError = new Error('The backend must use https')
  const { authorization, connect } = setup({
    prepareChainAddition: async () => {
      throw parseError
    },
  })

  await connect()

  expect(await rejectionOf(authorization.addChain({ origin: ORIGIN, params: {} }))).toMatchObject({
    cause: parseError,
    code: -32602,
    message: 'The backend must use https',
  })
})

test('switching to a known network adds it to the session once approved', async () => {
  const other = 'liquid:other'
  const { asked, authorization, connect, emitted, state } = setup({
    resolveKnownChain: async chainId => (chainId === other ? { name: 'Other' } : null),
  })

  await connect()

  expect(
    await rejectionOf(authorization.switchChain({ origin: ORIGIN, params: { chainId: 'x:y' } })),
  ).toMatchObject({ code: 4902 })
  expect(await authorization.switchChain({ origin: ORIGIN, params: { chainId: other } })).toEqual({
    chainId: other,
  })
  expect(asked.at(-1)?.data).toMatchObject({
    chainId: other,
    chainName: 'Other',
    kind: 'dappSwitchChain',
  })
  expect(Object.values(state.model?.dappSessions ?? {})[0]?.scope.chains).toEqual([CHAIN, other])
  expect(emitted).toEqual(['wallet_sessionChanged'])
})

test('a session lists each account by the identifier scoped to the dapp origin', async () => {
  const { connect } = setup({
    resolveConnectedAccountIds: async () => ['liquid:testnet:global'],
    scopeAccountIdentifier: (accountIdentifier, scopedTo) => `${accountIdentifier}@${scopedTo}`,
  })

  const session = await connect()

  expect(session.sessionScopes[CHAIN]?.accounts).toEqual([`liquid:testnet:global@${ORIGIN}`])
})

test('a chain whose accounts fail to resolve is still granted, with no accounts and a warning', async () => {
  const warnings: unknown[] = []
  const { connect } = setup({
    logger: { warn: (_message: string, context?: unknown) => warnings.push(context) },
    resolveConnectedAccountIds: async () => {
      throw new Error('locked')
    },
  })

  const session = await connect()

  expect(session.sessionScopes[CHAIN]?.accounts).toEqual([])
  expect(warnings).toEqual([expect.objectContaining({ chainId: CHAIN })])
})

function grantingEverything(model: AccountModelState): AccountModelState {
  return {
    ...model,
    dappSessions: Object.fromEntries(
      Object.entries(model.dappSessions).map(([id, session]) => [
        id,
        {
          ...session,
          scope: {
            ...session.scope,
            methods: Object.fromEntries(Object.keys(session.scope.methods).map(m => [m, true])),
          },
        },
      ]),
    ),
  }
}

function groupIds(model: AccountModelState | null): AccountGroupId[] {
  return Object.values(model?.accountGroups ?? {}).map(group => group.id)
}
