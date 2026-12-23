import { expect, test } from 'bun:test'

import { KEY_MANAGER_STATE_VERSION } from '../key-manager/state/constants'
import { isKeyManagerState } from '../key-manager/state/guards'
import {
  createTestFamily,
  createTestDappCore,
  settle,
  TEST_FAILING_METHOD,
  TEST_REQUESTER,
  testAddressOf,
  testChainRecord,
} from '../testing/dappCore'
import { rejectionOf } from '../testing/rejection'
import type { ConfirmationRequest } from '../wallet-rpc/confirmation'
import {
  DAPP_CONNECT_CONFIRMATION_KIND,
  type DappConnectConfirmationData,
  isDappConnectConfirmationData,
} from './connectConfirmation'
import type { DappRequester } from './contract'
import { DAPP_SESSION_TTL_MS } from './createDappProvider'

// Two families share the bip122 namespace and serve disjoint methods.
const A_CHAIN = 'bip122:aaaa'
const B_CHAIN = 'bip122:bbbb'
// A chain of a family that serves no dapps.
const IDLE_CHAIN = 'bip122:cccc'
const A_NOTIFICATIONS = ['accountsChanged', 'chainChanged', 'liquid_changed']

function setup() {
  const groupA = createTestFamily({
    chains: { [A_CHAIN]: 'Chain A' },
    id: 'liquid',
    methods: ['getBalance', 'signPset', TEST_FAILING_METHOD],
    readMethods: ['getBalance'],
  })
  const groupB = createTestFamily({
    chains: { [B_CHAIN]: 'Chain B' },
    id: 'bitcoin',
    methods: ['b_read'],
    notifications: ['accountsChanged'],
    readMethods: ['b_read'],
  })
  const core = createTestDappCore({ bitcoin: groupB, liquid: groupA })

  return { ...core, groupA, groupB }
}

const accountsOf = (chainId: string, ids: readonly string[]) =>
  ids.map(id => `${chainId}:${testAddressOf(id)}`)

/** The accounts the last connect page showed as already connected. */
function connectedOnLastPage(asked: readonly ConfirmationRequest[]): string[] {
  const data = asked.at(-1)?.data

  if (!isDappConnectConfirmationData(data)) throw new Error('No connect page was shown.')

  return data.accounts.filter(account => account.isConnected).map(account => account.id)
}

test('a session holds the requested methods each family serves and every notification it declares', async () => {
  const { accountGroupIds, asked, connect, storedSessions } = setup()

  const result = await connect({
    [A_CHAIN]: {
      methods: ['getBalance', 'signPset', 'b_read'],
      notifications: ['accountsChanged', 'x'],
    },
    [B_CHAIN]: { methods: ['b_read', 'getBalance'], notifications: ['chainChanged'] },
    'bip122:dddd': { methods: ['getBalance'] },
  })

  expect(result).toEqual({
    scopes: {
      [A_CHAIN]: {
        accounts: accountsOf(A_CHAIN, accountGroupIds),
        methods: ['getBalance', 'signPset'],
        notifications: A_NOTIFICATIONS,
      },
      [B_CHAIN]: {
        accounts: accountsOf(B_CHAIN, accountGroupIds),
        methods: ['b_read'],
        notifications: ['accountsChanged'],
      },
    },
    sessionId: storedSessions()[0]!.id,
  })
  expect(asked[0]?.data).toEqual({
    accounts: expect.any(Array),
    chains: [
      {
        family: 'liquid',
        chainId: A_CHAIN,
        methods: [
          { id: 'getBalance', read: true },
          { id: 'signPset', read: false },
        ],
        name: 'Chain A (liquid)',
      },
      {
        family: 'bitcoin',
        chainId: B_CHAIN,
        methods: [{ id: 'b_read', read: true }],
        name: 'Chain B (bitcoin)',
      },
    ],
    kind: DAPP_CONNECT_CONFIRMATION_KIND,
    requester: TEST_REQUESTER,
  } satisfies DappConnectConfirmationData)
  expect(storedSessions()[0]).toMatchObject({ requester: TEST_REQUESTER })
})

test('a namespace-keyed scope is refused: CAIP-25 (2025-08) takes chain-keyed scopes only', async () => {
  const { asked, connect } = setup()

  expect(
    await rejectionOf(
      connect({ bip122: { methods: ['getBalance'], references: ['aaaa', 'bbbb'] } }),
    ),
  ).toMatchObject({ code: -32602 })
  expect(asked).toEqual([])
})

test('the requester is stored with its known fields only, so the vault still reads back', async () => {
  const { connect, state, storedSessions } = setup()
  const loose = {
    metadata: { description: null, name: 'Loose', url: 'https://loose.example' },
    verified: { origin: 'https://loose.example', validation: 'MAYBE', isScam: 'no' },
  } as unknown as DappRequester

  await connect({ [A_CHAIN]: { methods: ['getBalance'] } }, { requester: loose })

  expect(storedSessions()[0]?.requester).toEqual({
    metadata: { icons: [], name: 'Loose', url: 'https://loose.example' },
    verified: { origin: 'https://loose.example', validation: 'UNKNOWN' },
  })
  expect(
    isKeyManagerState({
      accountModel: state.model,
      createdAt: 1,
      secretMaterials: {},
      updatedAt: 1,
      version: KEY_MANAGER_STATE_VERSION,
    }),
  ).toBe(true)
})

test('a request the wallet cannot serve fails as CAIP-25 defines, before anyone is asked', async () => {
  const { asked, connect } = setup()

  expect(await rejectionOf(connect({ 'bip122:dddd': { methods: ['getBalance'] } }))).toMatchObject({
    code: 5100,
  })
  expect(await rejectionOf(connect({ [A_CHAIN]: { methods: ['b_read'] } }))).toMatchObject({
    code: 5101,
  })
  expect(await rejectionOf(connect({ 'not a scope': { methods: [] } }))).toMatchObject({
    code: -32602,
  })
  expect(await rejectionOf(connect({}))).toMatchObject({ code: -32602 })
  expect(await rejectionOf(connect({ [A_CHAIN]: { methods: ['getBalance'] } }, {}))).toMatchObject({
    code: -32602,
  })
  expect(asked).toEqual([])
})

test('a chain of a family that serves no dapps fails as an unsupported chain', async () => {
  const { asked, connect } = createTestDappCore(
    {
      liquid: createTestFamily({
        chains: { [A_CHAIN]: 'Chain A' },
        id: 'liquid',
        methods: ['getBalance'],
        readMethods: ['getBalance'],
      }),
    },
    { extraChains: [testChainRecord('bitcoin', IDLE_CHAIN, 'Idle')] },
  )

  expect(await rejectionOf(connect({ [IDLE_CHAIN]: { methods: ['getBalance'] } }))).toMatchObject({
    code: 5100,
  })
  expect(asked).toEqual([])
})

test('notifications the family does not declare never refuse a connection', async () => {
  const { connect } = setup()

  const { scopes } = await connect({
    [B_CHAIN]: { methods: [], notifications: ['chainChanged', 'unknown'] },
  })

  expect(scopes[B_CHAIN]?.notifications).toEqual(['accountsChanged'])
})

test('a refused connection rejects with 4001 and stores nothing', async () => {
  const { connect, setAnswer, storedSessions } = setup()

  setAnswer(() => ({ approved: false }))

  expect(await rejectionOf(connect({ [A_CHAIN]: { methods: ['getBalance'] } }))).toMatchObject({
    code: 4001,
  })
  expect(storedSessions()).toEqual([])
})

test('a dapp updates its session by its sessionId, and hears no notification for it', async () => {
  const { connect, notifications, provider, storedSessions } = setup()
  const { sessionId } = await connect({ [A_CHAIN]: { methods: ['getBalance'] } })

  const updated = await provider.request(
    {
      method: 'wallet_createSession',
      params: { scopes: { [B_CHAIN]: { methods: ['b_read'], notifications: [] } }, sessionId },
    },
    { requester: TEST_REQUESTER },
  )

  expect(updated.sessionId).toBe(sessionId)
  expect(Object.keys(updated.scopes)).toEqual([B_CHAIN])
  expect(storedSessions()).toHaveLength(1)
  await settle()
  expect(notifications).toEqual([])
  expect(
    await rejectionOf(
      provider.request(
        {
          method: 'wallet_createSession',
          params: {
            scopes: { [B_CHAIN]: { methods: ['b_read'], notifications: [] } },
            sessionId: 'nope',
          },
        },
        { requester: TEST_REQUESTER },
      ),
    ),
  ).toMatchObject({ code: 0, message: 'Unknown error' })
})

test('a method call answers in the CAIP-27 envelope; what the session does not hold is 4100 inside it', async () => {
  const { connect, groupA, invoke } = setup()
  const { sessionId } = await connect({
    [A_CHAIN]: { methods: ['getBalance', TEST_FAILING_METHOD] },
  })

  expect(await invoke(sessionId, A_CHAIN, 'getBalance')).toEqual({
    chainId: A_CHAIN,
    result: { method: 'getBalance', result: { method: 'getBalance' } },
    sessionId,
  })
  expect(await invoke(sessionId, B_CHAIN, 'b_read')).toEqual({
    chainId: B_CHAIN,
    error: {
      code: 4100,
      message: 'The requested account and/or method has not been authorized by the user.',
    },
    sessionId,
  })
  expect(await invoke(sessionId, A_CHAIN, 'signPset')).toMatchObject({ error: { code: 4100 } })
  expect(await invoke(sessionId, A_CHAIN, TEST_FAILING_METHOD)).toMatchObject({
    chainId: A_CHAIN,
    error: { code: -32602, message: 'Bad params.' },
    sessionId,
  })
  expect(groupA.calls.map(call => call.request.method)).toEqual(['getBalance', TEST_FAILING_METHOD])
  expect(groupA.calls[0]?.context.requester).toEqual(TEST_REQUESTER)
})

test('an unknown or missing session is the generic code 0 for every session method', async () => {
  const { invoke, provider } = setup()

  expect(await rejectionOf(invoke('nope', A_CHAIN, 'getBalance'))).toMatchObject({ code: 0 })
  expect(
    await rejectionOf(
      provider.request({ method: 'wallet_getSession', params: { sessionId: 'nope' } }),
    ),
  ).toMatchObject({ code: 0 })
  expect(
    await rejectionOf(provider.request({ method: 'wallet_revokeSession', params: {} })),
  ).toMatchObject({ code: 0 })
})

test('only a read the person pre-approved runs without asking', async () => {
  const { accountGroupIds, asked, connect, invoke, setAnswer } = setup()

  setAnswer(() => ({
    approved: true,
    result: {
      grantedAccountGroupIds: accountGroupIds,
      preApproved: { [A_CHAIN]: ['getBalance', 'signPset'] },
    },
  }))

  const { sessionId } = await connect({ [A_CHAIN]: { methods: ['getBalance', 'signPset'] } })

  setAnswer(() => ({ approved: true }))
  asked.length = 0
  await invoke(sessionId, A_CHAIN, 'getBalance')
  expect(asked).toEqual([])

  await invoke(sessionId, A_CHAIN, 'signPset')
  expect(asked.map(request => request.method)).toEqual(['signPset'])
  // The network the dapp named, so the page never shows the one the wallet looks at.
  expect(asked[0]?.chain?.id).toBe(A_CHAIN)
})

test('getSession tells the scopes; revokeSession ends the session quietly', async () => {
  const { accountGroupIds, appEvents, connect, notifications, provider } = setup()
  const { sessionId } = await connect({ [A_CHAIN]: { methods: ['getBalance'] } })

  expect(await provider.request({ method: 'wallet_getSession', params: { sessionId } })).toEqual({
    sessionScopes: {
      [A_CHAIN]: {
        accounts: accountsOf(A_CHAIN, accountGroupIds),
        methods: ['getBalance'],
        notifications: A_NOTIFICATIONS,
      },
    },
  })

  appEvents.length = 0
  expect(await provider.request({ method: 'wallet_revokeSession', params: { sessionId } })).toBe(
    true,
  )
  expect(
    await rejectionOf(provider.request({ method: 'wallet_getSession', params: { sessionId } })),
  ).toMatchObject({ code: 0 })
  await settle()
  expect(notifications).toEqual([])
  expect(appEvents).toEqual(['dappSessionsUpdated'])
  expect(await provider.listSessions()).toEqual([])
})

test('an aborted request withdraws its confirmation and rejects with 4001', async () => {
  const { confirmations, connect, invoke, setAnswer, storedSessions } = setup()
  const { sessionId } = await connect({ [A_CHAIN]: { methods: ['signPset'] } })

  setAnswer(() => null)

  const connecting = new AbortController()
  const pendingConnect = rejectionOf(
    connect(
      { [A_CHAIN]: { methods: ['signPset'] } },
      { requester: TEST_REQUESTER, signal: connecting.signal },
    ),
  )

  await settle()
  expect(confirmations.getActive()).toMatchObject({ stage: 'review' })
  connecting.abort()
  expect(await pendingConnect).toMatchObject({ code: 4001 })
  expect(storedSessions()).toHaveLength(1)

  const calling = new AbortController()
  const pendingCall = invoke(sessionId, A_CHAIN, 'signPset', { signal: calling.signal })

  await settle()
  calling.abort()
  expect(await pendingCall).toMatchObject({ error: { code: 4001 }, sessionId })
  await settle()
  expect(confirmations.getActive()).toBeNull()
})

test('while locked a read rejects 4100 at once; another call waits for the unlock, listed by its dapp', async () => {
  const { advance, confirmations, connect, invoke, lock, unlock, unlockTimeoutMs } = setup()
  const { sessionId } = await connect({ [A_CHAIN]: { methods: ['getBalance', 'signPset'] } })

  lock()

  expect(await rejectionOf(invoke(sessionId, A_CHAIN, 'getBalance'))).toMatchObject({ code: 4100 })

  const waiting = invoke(sessionId, A_CHAIN, 'signPset')

  await settle()
  expect(confirmations.getAwaitingUnlock()).toEqual([TEST_REQUESTER])

  unlock()
  expect(await waiting).toMatchObject({ result: { method: 'signPset' } })
  expect(confirmations.getAwaitingUnlock()).toEqual([])

  lock()

  const timedOut = rejectionOf(invoke(sessionId, A_CHAIN, 'signPset'))

  await settle()
  advance(unlockTimeoutMs)
  expect(await timedOut).toMatchObject({ code: 4100 })

  const aborted = new AbortController()
  const abortedWait = rejectionOf(
    invoke(sessionId, A_CHAIN, 'signPset', { signal: aborted.signal }),
  )

  await settle()
  aborted.abort()
  expect(await abortedWait).toMatchObject({ code: 4001 })
  expect(confirmations.getAwaitingUnlock()).toEqual([])
})

test("a locked core that does not know the session lists the transport's requester while it waits", async () => {
  const { confirmations, invoke, lock, unlock } = setup()
  const transportRequester = {
    ...TEST_REQUESTER,
    verified: { ...TEST_REQUESTER.verified, validation: 'UNKNOWN' as const },
  }

  lock()

  const waiting = rejectionOf(
    invoke('unknown-to-the-index', A_CHAIN, 'signPset', { requester: transportRequester }),
  )

  await settle()
  expect(confirmations.getAwaitingUnlock()).toEqual([transportRequester])

  unlock()
  expect(await waiting).toMatchObject({ code: 0 })
})

test('a dapp pairing again from the same verified origin sees its accounts as connected', async () => {
  const { accountGroupIds, asked, connect, setAnswer } = setup()
  const [, second] = accountGroupIds
  // Declares the same url, but Verify found another origin.
  const elsewhere = {
    ...TEST_REQUESTER,
    verified: { origin: 'https://other.example', validation: 'VALID' as const },
  }

  setAnswer(() => ({
    approved: true,
    result: { grantedAccountGroupIds: [second], preApproved: {} },
  }))
  await connect({ [A_CHAIN]: { methods: ['getBalance'] } })
  setAnswer(() => ({ approved: false }))

  await rejectionOf(connect({ [A_CHAIN]: { methods: ['getBalance'] } }))
  expect(connectedOnLastPage(asked)).toEqual([second])

  await rejectionOf(connect({ [A_CHAIN]: { methods: ['getBalance'] } }, { requester: elsewhere }))
  expect(connectedOnLastPage(asked)).toEqual([])
})

test('only a VALID origin on both sides matches; never UNKNOWN, INVALID or the declared url', async () => {
  const { accountGroupIds, asked, connect, setAnswer } = setup()
  const unverified = (validation: 'INVALID' | 'UNKNOWN') => ({
    ...TEST_REQUESTER,
    verified: { ...TEST_REQUESTER.verified, validation },
  })

  await connect({ [A_CHAIN]: { methods: ['getBalance'] } }, { requester: unverified('UNKNOWN') })
  setAnswer(() => ({ approved: false }))

  // The stored session's origin was not verified, so a VALID request does not match it.
  await rejectionOf(connect({ [A_CHAIN]: { methods: ['getBalance'] } }))
  expect(connectedOnLastPage(asked)).toEqual([])

  setAnswer(() => ({
    approved: true,
    result: { grantedAccountGroupIds: accountGroupIds, preApproved: {} },
  }))
  await connect({ [A_CHAIN]: { methods: ['getBalance'] } })
  setAnswer(() => ({ approved: false }))

  for (const validation of ['INVALID', 'UNKNOWN'] as const) {
    await rejectionOf(
      connect({ [A_CHAIN]: { methods: ['getBalance'] } }, { requester: unverified(validation) }),
    )
    expect(connectedOnLastPage(asked)).toEqual([])
  }
})

test('a disconnect while locked waits for the unlock without asking for the person', async () => {
  const { confirmations, connect, lock, provider, unlock } = setup()
  const { sessionId } = await connect({ [A_CHAIN]: { methods: ['getBalance'] } })

  lock()

  const revoking = provider.request(
    { method: 'wallet_revokeSession', params: { sessionId } },
    { requester: TEST_REQUESTER },
  )

  await settle()
  expect(confirmations.getAwaitingUnlock()).toEqual([])

  unlock()
  expect(await revoking).toBe(true)
})

test('a lock tells each session it has no accounts, and nothing else', async () => {
  const { connect, lock, notifications, unlock, accountGroupIds } = setup()
  const { sessionId } = await connect({
    [A_CHAIN]: { methods: ['getBalance'] },
    [B_CHAIN]: { methods: ['b_read'] },
  })

  lock()
  await settle()
  expect(notifications).toEqual(
    [A_CHAIN, B_CHAIN].map(scope => ({
      method: 'wallet_notify',
      params: { notification: { method: 'accountsChanged', params: [] }, scope, sessionId },
    })),
  )

  notifications.length = 0
  unlock()
  await settle()
  expect(notifications).toEqual(
    [A_CHAIN, B_CHAIN].map(scope => ({
      method: 'wallet_notify',
      params: {
        notification: { method: 'accountsChanged', params: accountsOf(scope, accountGroupIds) },
        scope,
        sessionId,
      },
    })),
  )
})

test("an account change tells the accounts, then the family's follow-up; the network looked at is no news", async () => {
  const { accountGroupIds, connect, events, notifications } = setup()
  const { sessionId } = await connect({
    [A_CHAIN]: {
      methods: ['getBalance'],
      notifications: ['accountsChanged', 'chainChanged', 'liquid_changed'],
    },
  })

  events.emit('accountsChanged')
  await settle()
  events.emit('chainChanged', { chainId: A_CHAIN })
  events.emit('chainChanged', { chainId: B_CHAIN })

  expect(notifications.map(({ params }) => params)).toEqual([
    {
      notification: { method: 'accountsChanged', params: accountsOf(A_CHAIN, accountGroupIds) },
      scope: A_CHAIN,
      sessionId,
    },
    { notification: { method: 'liquid_changed', params: {} }, scope: A_CHAIN, sessionId },
  ])
})

test('an expired session is revoked by the wallet with empty scopes', async () => {
  const { advance, connect, notifications, provider } = setup()
  const { sessionId } = await connect({ [A_CHAIN]: { methods: ['getBalance'] } })

  advance(DAPP_SESSION_TTL_MS)

  expect(await provider.listSessions()).toEqual([])
  expect(notifications).toEqual([
    { method: 'wallet_sessionChanged', params: { sessionId, sessionScopes: {} } },
  ])
})

// The WalletConnect transport ends the dApp's session on these empty scopes.
test('removing the only account a session holds revokes it with empty scopes', async () => {
  const { accountGroupIds, connect, events, notifications, provider, registry, setAnswer, state } =
    setup()
  const [, second] = accountGroupIds

  setAnswer(() => ({
    approved: true,
    result: { grantedAccountGroupIds: [second], preApproved: {} },
  }))
  const { sessionId } = await connect({ [A_CHAIN]: { methods: ['getBalance'] } })

  notifications.length = 0
  state.model = registry.removeAccountGroup({
    accountGroupId: second,
    accountModel: state.model!,
  }).accountModel
  events.emit('accountsChanged')
  await settle()

  expect(await provider.listSessions()).toEqual([])
  expect(notifications).toEqual([
    { method: 'wallet_sessionChanged', params: { sessionId, sessionScopes: {} } },
  ])
})

test('a used session lives on past its first lifetime', async () => {
  const { advance, connect, invoke, provider } = setup()
  const { sessionId } = await connect({ [A_CHAIN]: { methods: ['getBalance'] } })

  advance(DAPP_SESSION_TTL_MS / 2)
  await invoke(sessionId, A_CHAIN, 'getBalance')
  advance(DAPP_SESSION_TTL_MS / 2)

  expect(await provider.listSessions()).toEqual([{ expiresAt: expect.any(Number), sessionId }])
})

test('an unknown method is 4200', async () => {
  const { provider } = setup()

  expect(
    await rejectionOf(provider.request({ method: 'wallet_unknownMethod', params: {} } as never)),
  ).toMatchObject({ code: 4200 })
})
