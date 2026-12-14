import { expect, test } from 'bun:test'

import type { AccountModelState } from '../accounts/account-registry/model/account-model'
import { createAccountsService } from '../accounts/service'
import { type Caip25Scopes, JETTY_METHOD_POLICY_PROPERTY } from '../caip25'
import { KEY_MANAGER_STATE_VERSION } from '../key-manager/state/constants'
import type { KeyManagerState } from '../key-manager/types'
import {
  createTestDappCore,
  createTestFamily,
  settle,
  TEST_ORIGIN,
  TEST_REQUESTER,
  TEST_TRANSPORT,
} from '../testing/dappCore'
import { rejectionOf } from '../testing/rejection'
import { type DappConnectResult, isDappConnectConfirmationData } from './connectConfirmation'
import { DAPP_SESSION_TTL_MS } from './createDappAuthorization'
import { dappAuthorizationErrors } from './errors'

const DAY_MS = 24 * 60 * 60 * 1000

const A_CHAIN = 'bip122:aaaa'
const A_OTHER = 'bip122:abab'
const A_ADDED = 'bip122:adad'
const B_CHAIN = 'bip122:bbbb'

const READ = { id: 'getBalance', preApprovable: true }
const SIGN = { id: 'signPset', preApprovable: false }
const SWITCH = { chainRequest: 'switch', id: 'wallet_switchChain', preApprovable: false } as const
const ADD = { chainRequest: 'add', id: 'wallet_addChain', preApprovable: false } as const
const B_READ = { id: 'b_read', preApprovable: true }
const B_SIGN = { id: 'b_sign', preApprovable: false }

function setup(options: Parameters<typeof createTestDappCore>[1] = {}) {
  const familyA = createTestFamily({
    addedChain: { chainId: A_ADDED, name: 'Added' },
    chains: { [A_CHAIN]: 'Chain A', [A_OTHER]: 'Other A' },
    id: 'a',
    methods: [READ, SIGN, SWITCH, ADD],
  })
  const familyB = createTestFamily({
    chains: { [B_CHAIN]: 'Chain B' },
    id: 'b',
    methods: [B_READ, B_SIGN],
  })

  return { familyA, familyB, ...createTestDappCore([familyA, familyB], options) }
}

test('a non-read waits for unlock and a read while locked rejects at once, neither asking nor dispatching', async () => {
  let unlockWaits = 0
  let locked = false
  const core = setup({
    waitForUnlock: async () => {
      if (!locked) return

      unlockWaits++

      throw dappAuthorizationErrors.walletLocked('locked')
    },
  })

  await core.connect({ [A_CHAIN]: [READ.id, SIGN.id] })

  const asked = core.asked.length

  locked = true
  core.lock()

  const requests = [
    () => core.invoke(A_CHAIN, SIGN.id),
    () =>
      core.authorization.createSession({
        params: {},
        requester: TEST_REQUESTER,
        transport: TEST_TRANSPORT,
      }),
    () => core.authorization.revokeSession({ session: core.sessionRef() }),
  ]

  for (const request of requests) {
    expect(await rejectionOf(request())).toMatchObject({ code: 4900 })
  }

  expect(unlockWaits).toBe(requests.length)

  expect(await rejectionOf(core.invoke(A_CHAIN, READ.id))).toMatchObject({ code: 4900 })
  expect(
    await rejectionOf(core.authorization.getSession({ session: core.sessionRef() })),
  ).toMatchObject({ code: 4900 })
  expect(
    await rejectionOf(core.authorization.listSessions({ transport: TEST_TRANSPORT })),
  ).toMatchObject({ code: 4900 })
  expect(unlockWaits).toBe(requests.length)
  expect({ asked: core.asked.length, calls: core.familyA.calls.length }).toEqual({
    asked,
    calls: 0,
  })
})

test('connecting asks once with the chains grouped under their family methods, and grants the chosen accounts and pre-approvable reads only', async () => {
  const core = setup()
  const [first] = core.accountGroupIds

  core.setAnswer(() => ({
    approved: true,
    result: {
      grantedAccountGroupIds: [first],
      preApproved: { [A_CHAIN]: [READ.id, SIGN.id] },
    } satisfies DappConnectResult,
  }))

  const pending = await core.authorization.createSession({
    params: {
      optionalScopes: {
        [A_CHAIN]: { methods: ['unknown'], notifications: [] },
        bip122: { methods: [B_READ.id], notifications: [], references: ['bbbb'] },
      },
      requiredScopes: { [A_CHAIN]: { methods: [READ.id, SIGN.id], notifications: [] } },
    },
    requester: TEST_REQUESTER,
    transport: TEST_TRANSPORT,
  })
  const data = core.asked[0]?.data

  expect(core.asked).toHaveLength(1)
  expect(core.asked[0]?.requester).toEqual(TEST_REQUESTER)
  expect(isDappConnectConfirmationData(data) && data).toMatchObject({
    chains: [
      { chainId: A_CHAIN, familyId: 'a', methods: [READ, SIGN], name: 'Chain A' },
      { chainId: B_CHAIN, familyId: 'b', methods: [B_READ], name: 'Chain B' },
    ],
    requester: TEST_REQUESTER,
  })
  expect(pending.sessionScopes).toEqual({
    [A_CHAIN]: {
      accounts: [`${A_CHAIN}:${first}@${TEST_ORIGIN}`],
      methods: [READ.id, SIGN.id],
      notifications: ['accountsChanged', 'chainChanged', 'a_changed'],
    },
    [B_CHAIN]: {
      accounts: [`${B_CHAIN}:${first}@${TEST_ORIGIN}`],
      methods: [B_READ.id],
      notifications: ['accountsChanged', 'chainChanged', 'b_changed'],
    },
  })
  expect(pending.scopedProperties).toEqual({
    [A_CHAIN]: { [JETTY_METHOD_POLICY_PROPERTY]: { [READ.id]: true, [SIGN.id]: false } },
    [B_CHAIN]: { [JETTY_METHOD_POLICY_PROPERTY]: { [B_READ.id]: false } },
  })
  expect(pending.expiresAt).toBe(core.clock.now() + DAPP_SESSION_TTL_MS)
})

test('a required scope on an unknown chain, with a method its family lacks, or naming no chain is refused before asking', async () => {
  const core = setup()
  const requiredScopes: Caip25Scopes[] = [
    { 'eip155:1': { methods: ['eth_sendTransaction'], notifications: [] } },
    { [A_CHAIN]: { methods: [READ.id, 'unknown'], notifications: [] } },
    { eip155: { methods: [], notifications: [] } },
  ]

  for (const required of requiredScopes) {
    expect(
      await rejectionOf(
        core.authorization.createSession({
          params: {
            optionalScopes: { [A_CHAIN]: { methods: [READ.id], notifications: [] } },
            requiredScopes: required,
          },
          requester: TEST_REQUESTER,
          transport: TEST_TRANSPORT,
        }),
      ),
    ).toMatchObject({ code: 5100 })
  }

  expect(core.asked).toEqual([])
})

test('nothing is stored until the transport commits its session id, and a session id is stored once', async () => {
  const core = setup()
  const pending = await core.authorization.createSession({
    params: { requiredScopes: { [A_CHAIN]: { methods: [READ.id], notifications: [] } } },
    requester: TEST_REQUESTER,
    transport: TEST_TRANSPORT,
  })

  expect(core.storedSessions()).toEqual([])
  expect(await core.authorization.getSession({ session: core.sessionRef() })).toBeNull()

  await pending.commit('topic-1')

  expect(core.storedSessions()).toMatchObject([
    {
      accountGroupIds: core.accountGroupIds,
      expiresAt: pending.expiresAt,
      iconUrl: TEST_REQUESTER.iconUrl,
      name: TEST_REQUESTER.name,
      origin: TEST_ORIGIN,
      transport: TEST_TRANSPORT,
      transportSessionId: 'topic-1',
      verification: 'verified',
    },
  ])
  expect(await core.authorization.getSession({ session: core.sessionRef() })).toEqual({
    expiresAt: pending.expiresAt,
    scopedProperties: pending.scopedProperties,
    sessionScopes: pending.sessionScopes,
  })
  expect(core.appEvents).toEqual(['wallet_sessionChanged'])
  expect(await rejectionOf(pending.commit('topic-1'))).toMatchObject({ code: -32602 })
})

test('a second session of the same origin keeps the first, and its prompt shows the accounts already connected', async () => {
  const core = setup()
  const [first] = core.accountGroupIds

  core.setAnswer(() => ({
    approved: true,
    result: { grantedAccountGroupIds: [first], preApproved: {} } satisfies DappConnectResult,
  }))
  await core.connect({ [A_CHAIN]: [READ.id] })
  await core.connect({ [A_CHAIN]: [READ.id] }, { topic: 'topic-2' })

  const data = core.asked[1]?.data

  expect(isDappConnectConfirmationData(data) && data.accounts.map(a => a.isConnected)).toEqual([
    true,
    false,
  ])
  expect(await core.authorization.listSessions({ transport: TEST_TRANSPORT })).toEqual([
    { expiresAt: expect.any(Number), session: core.sessionRef('topic-1') },
    { expiresAt: expect.any(Number), session: core.sessionRef('topic-2') },
  ])
  expect(await core.authorization.listSessions({ transport: 'other' })).toEqual([])
})

test('a refused connection stores nothing, and one with no supported chain is not asked', async () => {
  const core = setup()

  core.setAnswer(() => ({ approved: false }))

  expect(await rejectionOf(core.connect({ [A_CHAIN]: [READ.id] }))).toMatchObject({ code: 4001 })
  expect(
    await rejectionOf(core.connect({ 'bip122:ffff': [READ.id], 'eip155:1': [READ.id] })),
  ).toMatchObject({ code: 5100 })
  expect(core.asked).toHaveLength(1)
  expect(core.storedSessions()).toEqual([])
})

test('a requester that is not an http(s) origin cannot connect', async () => {
  const core = setup()

  for (const origin of ['null', 'chrome-extension://abc', 'file:///tmp/x']) {
    expect(
      await rejectionOf(
        core.authorization.createSession({
          params: { requiredScopes: { [A_CHAIN]: { methods: [READ.id], notifications: [] } } },
          requester: { ...TEST_REQUESTER, origin },
          transport: TEST_TRANSPORT,
        }),
      ),
    ).toMatchObject({ code: 4100 })
  }

  expect(core.asked).toEqual([])
})

test('a call needs a session of its origin covering the chain and the method', async () => {
  const core = setup()

  expect(await rejectionOf(core.invoke(A_CHAIN, READ.id))).toMatchObject({ code: 4100 })

  await core.connect({ [A_CHAIN]: [READ.id] })

  expect(await rejectionOf(core.invoke(A_OTHER, READ.id))).toMatchObject({ code: 4100 })
  expect(await rejectionOf(core.invoke(A_CHAIN, SIGN.id))).toMatchObject({ code: 4100 })
  expect(
    await rejectionOf(core.invoke(A_CHAIN, READ.id, { origin: 'https://evil.example.org' })),
  ).toMatchObject({ code: 4100 })
  expect(await rejectionOf(core.invoke(A_CHAIN, READ.id, { origin: 'null' }))).toMatchObject({
    code: 4100,
  })
  expect(core.familyA.calls).toEqual([])

  expect(await core.invoke(A_CHAIN, READ.id)).toEqual({ method: READ.id })
})

test('two families on one namespace serve only their own methods on their own chains', async () => {
  const core = setup()

  await core.connect({ [A_CHAIN]: [READ.id, B_READ.id], [B_CHAIN]: [READ.id, B_READ.id] })

  expect(await rejectionOf(core.invoke(B_CHAIN, READ.id))).toMatchObject({ code: 4100 })
  expect(await rejectionOf(core.invoke(A_CHAIN, B_READ.id))).toMatchObject({ code: 4100 })
  expect(await core.invoke(B_CHAIN, B_READ.id)).toEqual({ method: B_READ.id })
  expect(core.familyA.calls).toEqual([])
  expect(core.familyB.calls).toMatchObject([
    { accountGroupIds: core.accountGroupIds, chainId: B_CHAIN, method: B_READ.id },
  ])
})

test('pre-approval is per chain and reaches the family as the call policy', async () => {
  const core = setup()

  core.setAnswer(() => ({
    approved: true,
    result: {
      grantedAccountGroupIds: core.accountGroupIds,
      preApproved: { [A_CHAIN]: [READ.id], [B_CHAIN]: [] },
    } satisfies DappConnectResult,
  }))
  await core.connect({ [A_CHAIN]: [READ.id, SIGN.id], [B_CHAIN]: [B_READ.id] })
  await core.invoke(A_CHAIN, READ.id)
  await core.invoke(B_CHAIN, B_READ.id)

  expect(core.familyA.calls.map(call => [...call.preApproved])).toEqual([[READ.id]])
  expect(core.familyB.calls.map(call => [...call.preApproved])).toEqual([[]])
  expect(core.familyA.calls[0]?.requester).toEqual(TEST_REQUESTER)
})

test('using a session extends its life, writing at most once a day, and an unused one ends', async () => {
  const core = setup()

  await core.connect({ [A_CHAIN]: [READ.id] })

  const [created] = core.storedSessions()
  const writes = core.writes.length

  core.clock.advance(DAY_MS - 1)
  await core.invoke(A_CHAIN, READ.id)

  expect(core.writes).toHaveLength(writes)

  core.clock.advance(1)
  await core.invoke(A_CHAIN, READ.id)

  expect(core.writes).toHaveLength(writes + 1)
  expect(core.storedSessions()[0]?.expiresAt).toBe(core.clock.now() + DAPP_SESSION_TTL_MS)
  expect(created?.expiresAt).toBeLessThan(core.clock.now() + DAPP_SESSION_TTL_MS)

  core.clock.advance(DAPP_SESSION_TTL_MS)

  expect(await core.authorization.listSessions({ transport: TEST_TRANSPORT })).toEqual([])
  expect(core.storedSessions()).toEqual([])
  expect(core.notices).toEqual([{ session: core.sessionRef(), type: 'ended' }])
  expect(await rejectionOf(core.invoke(A_CHAIN, READ.id))).toMatchObject({ code: 4100 })
})

test('an account change tells each session its accounts per chain with the follow-ups, and a lock or unlock its accounts alone', async () => {
  const core = setup()
  const [first, second] = core.accountGroupIds

  await core.connect({ [A_CHAIN]: [READ.id] })
  core.events.emit('accountsChanged')
  await settle()

  expect(core.notices).toEqual([
    {
      chainId: A_CHAIN,
      data: [`${A_CHAIN}:${first}@${TEST_ORIGIN}`, `${A_CHAIN}:${second}@${TEST_ORIGIN}`],
      name: 'accountsChanged',
      session: core.sessionRef(),
      type: 'event',
    },
    {
      chainId: A_CHAIN,
      data: { chainId: A_CHAIN, change: 'accounts' },
      name: 'a_changed',
      session: core.sessionRef(),
      type: 'event',
    },
  ])

  core.notices.length = 0
  core.lock()

  expect(core.notices).toEqual([
    {
      chainId: A_CHAIN,
      data: [],
      name: 'accountsChanged',
      session: core.sessionRef(),
      type: 'event',
    },
  ])

  core.notices.length = 0
  core.unlock()
  await settle()

  expect(core.notices).toEqual([
    {
      chainId: A_CHAIN,
      data: [`${A_CHAIN}:${first}@${TEST_ORIGIN}`, `${A_CHAIN}:${second}@${TEST_ORIGIN}`],
      name: 'accountsChanged',
      session: core.sessionRef(),
      type: 'event',
    },
  ])
})

test('a lock during an account-change broadcast sends no accounts after the empty list', async () => {
  const core = setup()
  const { promise: resolvable, resolve } = Promise.withResolvers<void>()
  const resolveAccounts = core.familyA.resolveAccounts

  await core.connect({ [A_CHAIN]: [READ.id] })
  core.familyA.resolveAccounts = async input => {
    await resolvable

    return resolveAccounts(input)
  }
  core.events.emit('accountsChanged')
  await settle()
  core.lock()
  resolve()
  await settle()

  expect(core.notices).toEqual([
    {
      chainId: A_CHAIN,
      data: [],
      name: 'accountsChanged',
      session: core.sessionRef(),
      type: 'event',
    },
  ])
})

test('a chain change reaches only the sessions on that chain', async () => {
  const core = setup()

  await core.connect({ [A_CHAIN]: [READ.id] })
  await core.connect({ [B_CHAIN]: [B_READ.id] }, { topic: 'topic-2' })
  core.events.emit('chainChanged', { chainId: B_CHAIN })

  expect(core.notices).toEqual([
    {
      chainId: B_CHAIN,
      data: B_CHAIN,
      name: 'chainChanged',
      session: core.sessionRef('topic-2'),
      type: 'event',
    },
    {
      chainId: B_CHAIN,
      data: { chainId: B_CHAIN, change: 'chain' },
      name: 'b_changed',
      session: core.sessionRef('topic-2'),
      type: 'event',
    },
  ])
})

test('the transport revoking its session removes it without a notice', async () => {
  const core = setup()

  expect(await core.authorization.revokeSession({ session: core.sessionRef() })).toEqual({
    revoked: false,
  })

  await core.connect({ [A_CHAIN]: [READ.id] })
  core.appEvents.length = 0

  expect(await core.authorization.revokeSession({ session: core.sessionRef() })).toEqual({
    revoked: true,
  })
  expect(core.storedSessions()).toEqual([])
  expect(core.notices).toEqual([])
  expect(core.appEvents).toEqual(['wallet_sessionChanged'])
})

test('a read while the transport revoke is being written still sends no notice', async () => {
  const core = setup()

  await core.connect({ [A_CHAIN]: [READ.id] })

  const release = core.holdWrites()
  const revoking = core.authorization.revokeSession({ session: core.sessionRef() })

  await settle()
  // Another write lands meanwhile, and a read picks it up before the revoke's own write.
  core.state.model = { ...(core.state.model as AccountModelState) }
  await core.authorization.listSessions({ transport: TEST_TRANSPORT })
  release()

  expect(await revoking).toEqual({ revoked: true })
  expect(core.storedSessions()).toEqual([])
  expect(core.notices).toEqual([])
})

test('a revoke that fails to write keeps the session, and its later removal by the wallet ends it', async () => {
  const core = setup()

  await core.connect({ [A_CHAIN]: [READ.id] })

  const model = core.state.model as AccountModelState
  const release = core.holdWrites()
  const revoking = core.authorization.revokeSession({ session: core.sessionRef() })

  await settle()
  core.lock()
  release()

  expect(await rejectionOf(revoking)).toBeInstanceOf(Error)

  core.state.model = model
  core.clock.advance(DAPP_SESSION_TTL_MS)

  expect(await core.authorization.listSessions({ transport: TEST_TRANSPORT })).toEqual([])
  expect(core.notices.filter(notice => notice.type === 'ended')).toEqual([
    { session: core.sessionRef(), type: 'ended' },
  ])
})

test('a session whose approved accounts are all gone by the commit is not stored', async () => {
  const core = setup()
  const pending = await core.authorization.createSession({
    params: { requiredScopes: { [A_CHAIN]: { methods: [READ.id], notifications: [] } } },
    requester: TEST_REQUESTER,
    transport: TEST_TRANSPORT,
  })
  const model = core.state.model as AccountModelState

  core.state.model = { ...model, accountGroups: {} }

  expect(await rejectionOf(pending.commit('topic-1'))).toMatchObject({ code: 4100 })
  expect(core.storedSessions()).toEqual([])
})

test('a read on a session the wallet has not loaded waits for unlock instead of rejecting', async () => {
  let unlockWaits = 0
  const core = setup({
    waitForUnlock: async () => {
      unlockWaits++

      throw dappAuthorizationErrors.walletLocked('locked')
    },
  })

  core.state.model = null

  expect(await rejectionOf(core.invoke(A_CHAIN, READ.id))).toMatchObject({ code: 4900 })
  expect(unlockWaits).toBe(1)
})

test('removing an account in the wallet updates the sessions that held it and ends those left with none', async () => {
  const core = setup()
  const [first, second] = core.accountGroupIds

  await core.connect({ [A_CHAIN]: [READ.id] })
  core.setAnswer(() => ({
    approved: true,
    result: { grantedAccountGroupIds: [second], preApproved: {} } satisfies DappConnectResult,
  }))
  await core.connect({ [B_CHAIN]: [B_READ.id] }, { topic: 'topic-2' })
  core.appEvents.length = 0

  const keyManagerState = (accountModel: AccountModelState): KeyManagerState => ({
    accountModel,
    createdAt: 0,
    secretMaterials: {},
    updatedAt: 0,
    version: KEY_MANAGER_STATE_VERSION,
  })
  const accounts = createAccountsService({
    clock: core.clock,
    crypto,
    events: core.events,
    keyManager: {
      getUnlockedState: () => keyManagerState(core.state.model as AccountModelState),
      updateUnlockedState: async update => {
        const next = update(keyManagerState(core.state.model as AccountModelState))

        core.state.model = next.accountModel

        return next
      },
    },
    purgeAccountPortfolio: async () => {},
  })

  await accounts.removeAccount({ accountGroupId: second })
  await settle()

  expect(core.notices.filter(notice => notice.type !== 'event')).toEqual([
    { session: core.sessionRef(), type: 'scopesChanged' },
    { session: core.sessionRef('topic-2'), type: 'ended' },
  ])
  expect(core.appEvents).toEqual(['wallet_sessionChanged'])
  expect(core.storedSessions().map(session => session.accountGroupIds)).toEqual([[first]])
})

test('switching to a known chain adds it to the session once approved', async () => {
  const core = setup()

  await core.connect({ [A_CHAIN]: [READ.id, SWITCH.id] })

  const asked = core.asked.length

  expect(await core.invoke(A_CHAIN, SWITCH.id, { params: { chainId: A_CHAIN } })).toEqual({
    chainId: A_CHAIN,
  })
  expect(core.asked).toHaveLength(asked)

  expect(
    await rejectionOf(core.invoke(A_CHAIN, SWITCH.id, { params: { chainId: 'bip122:ffff' } })),
  ).toMatchObject({ code: 4902 })
  expect(await rejectionOf(core.invoke(A_CHAIN, SWITCH.id, { params: {} }))).toMatchObject({
    code: -32602,
  })

  expect(await core.invoke(A_CHAIN, SWITCH.id, { params: { chainId: A_OTHER } })).toEqual({
    chainId: A_OTHER,
  })
  expect(core.asked.at(-1)?.data).toEqual({
    chainId: A_OTHER,
    chainName: 'Other A',
    kind: 'dappSwitchChain',
    requester: TEST_REQUESTER,
  })
  expect(core.storedSessions()[0]?.scopes[A_OTHER]).toEqual({
    events: ['accountsChanged', 'chainChanged', 'a_changed'],
    familyId: 'a',
    methods: { [READ.id]: false, [SWITCH.id]: false },
  })
  expect(core.notices).toEqual([{ session: core.sessionRef(), type: 'scopesChanged' }])
  expect(await core.invoke(A_OTHER, READ.id)).toEqual({ method: READ.id })
  expect(core.familyA.calls.map(call => call.method)).toEqual([READ.id])
})

test('a refused switch changes nothing', async () => {
  const core = setup()

  await core.connect({ [A_CHAIN]: [SWITCH.id] })
  core.setAnswer(() => ({ approved: false }))

  expect(
    await rejectionOf(core.invoke(A_CHAIN, SWITCH.id, { params: { chainId: A_OTHER } })),
  ).toMatchObject({ code: 4001 })
  expect(Object.keys(core.storedSessions()[0]?.scopes ?? {})).toEqual([A_CHAIN])
  expect(core.notices).toEqual([])
})

test('adding a network shows the family page, stores it once approved and adds it to the session', async () => {
  const core = setup()

  await core.connect({ [A_CHAIN]: [ADD.id] })

  expect(await core.invoke(A_CHAIN, ADD.id, { params: { name: 'Added' } })).toEqual({
    chainId: A_ADDED,
  })
  expect(core.asked.at(-1)?.data).toEqual({ kind: 'a.addChain', requester: TEST_REQUESTER })
  expect(Object.keys(core.storedSessions()[0]?.scopes ?? {})).toEqual([A_CHAIN, A_ADDED])
  expect(core.notices).toEqual([{ session: core.sessionRef(), type: 'scopesChanged' }])
})

test('an unreadable network proposal is refused with its parse error as the cause', async () => {
  const core = setup()

  await core.connect({ [A_CHAIN]: [ADD.id] })

  expect(
    await rejectionOf(core.invoke(A_CHAIN, ADD.id, { params: { name: 'Unknown' } })),
  ).toMatchObject({
    cause: expect.any(Error),
    code: -32602,
    message: 'The proposal is not readable.',
  })
})
