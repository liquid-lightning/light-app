import { expect, test } from 'bun:test'

import {
  createTestChainGroup,
  createTestDappCore,
  settle,
  TEST_REQUESTER,
  testAddressOf,
} from '../testing/dappCore'
import { rejectionOf } from '../testing/rejection'

const A_CHAIN = 'bip122:aaaa'
const B_CHAIN = 'bip122:bbbb'
// Every notification each test chain group declares: a session holds them all.
const A_NOTIFICATIONS = ['accountsChanged', 'chainChanged', 'group-a_changed']
const B_NOTIFICATIONS = ['accountsChanged', 'chainChanged', 'group-b_changed']

async function setup() {
  const core = createTestDappCore([
    createTestChainGroup({
      chains: { [A_CHAIN]: 'Chain A' },
      id: 'group-a',
      methods: ['getBalance', 'signPset'],
      readMethods: ['getBalance'],
    }),
    createTestChainGroup({
      chains: { [B_CHAIN]: 'Chain B' },
      id: 'group-b',
      methods: ['b_read'],
      readMethods: ['b_read'],
    }),
  ])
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
          chainGroupId: 'group-a',
          chainId: A_CHAIN,
          methods: [
            { id: 'getBalance', read: true },
            { id: 'signPset', read: false },
          ],
          name: 'Chain A (group-a)',
          notifications: A_NOTIFICATIONS,
          preApproved: [],
        },
        {
          chainGroupId: 'group-b',
          chainId: B_CHAIN,
          methods: [{ id: 'b_read', read: true }],
          name: 'Chain B (group-b)',
          notifications: B_NOTIFICATIONS,
          preApproved: [],
        },
      ],
      connectedAt: clock.now(),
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

test('disconnecting an account tells the dapp its scopes, and the last one revokes the session', async () => {
  const { accountGroupIds, appEvents, dappSessions, notifications, sessionId, storedSessions } =
    await setup()
  const [first, second] = accountGroupIds

  await dappSessions.revoke({ accountGroupId: first, sessionId })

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

  await dappSessions.revoke({ accountGroupId: second, sessionId })

  expect(notifications[1]).toEqual({
    method: 'wallet_sessionChanged',
    params: { sessionId, sessionScopes: {} },
  })
  expect(storedSessions()).toEqual([])
  expect(appEvents).toEqual(['dappSessionsUpdated', 'dappSessionsUpdated'])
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
