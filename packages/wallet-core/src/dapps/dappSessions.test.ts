import { expect, test } from 'bun:test'

import {
  createTestFamily,
  createTestDappCore,
  settle,
  TEST_REQUESTER,
  testAddressOf,
} from '../testing/dappCore'
import { rejectionOf } from '../testing/rejection'

const A_CHAIN = 'bip122:aaaa'
const B_CHAIN = 'bip122:bbbb'
// Every notification each test family declares: a session holds them all.
const A_NOTIFICATIONS = ['accountsChanged', 'chainChanged', 'liquid_changed']
const B_NOTIFICATIONS = ['accountsChanged', 'chainChanged', 'bitcoin_changed']

async function setup() {
  const core = createTestDappCore({
    liquid: createTestFamily({
      chains: { [A_CHAIN]: 'Chain A' },
      id: 'liquid',
      methods: ['getBalance', 'signPset'],
      readMethods: ['getBalance'],
    }),
    bitcoin: createTestFamily({
      chains: { [B_CHAIN]: 'Chain B' },
      id: 'bitcoin',
      methods: ['b_read'],
      readMethods: ['b_read'],
    }),
  })
  const { sessionId } = await core.connect({
    [A_CHAIN]: { methods: ['getBalance', 'signPset'], notifications: ['accountsChanged'] },
    [B_CHAIN]: { methods: ['b_read'] },
  })

  await settle()
  core.appEvents.length = 0
  core.notifications.length = 0

  return { ...core, sessionId }
}

test('the list shows each live session with its requester, chains, methods and policy', async () => {
  const { accountGroupIds, clock, dappSessions, sessionId } = await setup()

  expect(await dappSessions.list()).toEqual([
    {
      accountGroupIds,
      chains: [
        {
          family: 'liquid',
          chainId: A_CHAIN,
          methods: [
            { id: 'getBalance', read: true },
            { id: 'signPset', read: false },
          ],
          name: 'Chain A (liquid)',
          notifications: A_NOTIFICATIONS,
          preApproved: [],
        },
        {
          family: 'bitcoin',
          chainId: B_CHAIN,
          methods: [{ id: 'b_read', read: true }],
          name: 'Chain B (bitcoin)',
          notifications: B_NOTIFICATIONS,
          preApproved: [],
        },
      ],
      connectedAt: clock.now(),
      defaultAccountGroupId: accountGroupIds[0],
      expiresAt: expect.any(Number),
      requester: TEST_REQUESTER,
      sessionId,
    },
  ])
})

test('the list rejects with 4100 while locked', async () => {
  const { dappSessions, lock } = await setup()

  lock()

  expect(await rejectionOf(dappSessions.list())).toMatchObject({ code: 4100 })
})

test('changing the accounts tells the dapp its scopes, and disconnecting ends the session', async () => {
  const { accountGroupIds, appEvents, dappSessions, notifications, sessionId, storedSessions } =
    await setup()
  const [first, second] = accountGroupIds

  await dappSessions.setAccounts({ accountGroupIds: [second], sessionId })

  expect(notifications).toEqual([
    {
      method: 'wallet_sessionChanged',
      params: {
        sessionId,
        sessionScopes: {
          [A_CHAIN]: {
            accounts: [`${A_CHAIN}:${testAddressOf(second)}`],
            methods: ['getBalance', 'signPset'],
            notifications: A_NOTIFICATIONS,
          },
          [B_CHAIN]: {
            accounts: [`${B_CHAIN}:${testAddressOf(second)}`],
            methods: ['b_read'],
            notifications: B_NOTIFICATIONS,
          },
        },
      },
    },
  ])

  await dappSessions.setAccounts({ accountGroupIds: [first, second], sessionId })

  expect(storedSessions()[0]?.accountGroupIds).toEqual([first, second])

  notifications.length = 1
  await dappSessions.revoke({ sessionId })

  expect(notifications[1]).toEqual({
    method: 'wallet_sessionChanged',
    params: { sessionId, sessionScopes: {} },
  })
  expect(storedSessions()).toEqual([])
  expect(appEvents).toEqual(['dappSessionsUpdated', 'dappSessionsUpdated', 'dappSessionsUpdated'])
})

test('a dapp keeps at least one account, and only accounts of the wallet', async () => {
  const { accountGroupIds, dappSessions, sessionId, storedSessions } = await setup()

  for (const refused of [[], [accountGroupIds[0], 'account-group:missing' as const]]) {
    expect(
      await rejectionOf(dappSessions.setAccounts({ accountGroupIds: refused, sessionId })),
    ).toMatchObject({ code: -32602 })
  }

  expect(storedSessions()[0]?.accountGroupIds).toEqual(accountGroupIds)
})

test("a request that names no account runs on the dapp's own default one", async () => {
  const { accountGroupIds, dappSessions, notifications, registry, sessionId, state } = await setup()
  const [first, second] = accountGroupIds
  const defaultOf = async () => (await dappSessions.list())[0]?.defaultAccountGroupId

  // Selecting another account in the wallet does not move it.
  state.model = { ...state.model!, selectedAccountGroupId: second }
  expect(registry.getSelectedAccountGroup(state.model).id).toBe(second)
  expect(await defaultOf()).toBe(first)

  await dappSessions.setDefaultAccount({ accountGroupId: second, sessionId })
  expect(await defaultOf()).toBe(second)
  expect(notifications).toEqual([])

  // Left out of the accounts, it gives way.
  await dappSessions.setAccounts({ accountGroupIds: [first], sessionId })
  expect(await defaultOf()).toBe(first)

  // Named while its removal is still being written, it does not come back.
  await dappSessions.setAccounts({ accountGroupIds: [first, second], sessionId })
  const removal = dappSessions.setAccounts({ accountGroupIds: [first], sessionId })
  expect(
    await rejectionOf(dappSessions.setDefaultAccount({ accountGroupId: second, sessionId })),
  ).toMatchObject({ code: -32602 })
  await removal
  expect((await dappSessions.list())[0]?.accountGroupIds).toEqual([first])
  expect(
    await rejectionOf(dappSessions.setDefaultAccount({ accountGroupId: second, sessionId })),
  ).toMatchObject({ code: -32602 })
})

test('a policy change keeps only the reads of each chain, and the dapp hears nothing of it', async () => {
  const { appEvents, dappSessions, notifications, sessionId, storedSessions } = await setup()

  await dappSessions.setPolicy({
    preApproved: {
      [A_CHAIN]: ['getBalance', 'signPset'],
      [B_CHAIN]: ['b_read'],
      'bip122:none': ['x'],
    },
    sessionId,
  })

  expect(storedSessions()[0]?.scopes).toEqual({
    [A_CHAIN]: {
      methods: { getBalance: true, signPset: false },
      notifications: A_NOTIFICATIONS,
    },
    [B_CHAIN]: { methods: { b_read: true }, notifications: B_NOTIFICATIONS },
  })
  expect(notifications).toEqual([])
  expect(appEvents).toEqual(['dappSessionsUpdated'])
})
