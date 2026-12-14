import { expect, test } from 'bun:test'

import {
  createTestDappCore,
  createTestFamily,
  TEST_ORIGIN,
  TEST_REQUESTER,
  TEST_TRANSPORT,
} from '../testing/dappCore'
import { rejectionOf } from '../testing/rejection'
import type { DappConnectResult } from './connectConfirmation'

const A_CHAIN = 'bip122:aaaa'
const B_CHAIN = 'bip122:bbbb'
const READ = { id: 'getBalance', preApprovable: true }
const SIGN = { id: 'signPset', preApprovable: false }
const B_READ = { id: 'b_read', preApprovable: true }

async function setup() {
  const core = createTestDappCore([
    createTestFamily({ chains: { [A_CHAIN]: 'Chain A' }, id: 'a', methods: [READ, SIGN] }),
    createTestFamily({ chains: { [B_CHAIN]: 'Chain B' }, id: 'b', methods: [B_READ] }),
  ])

  core.setAnswer(() => ({
    approved: true,
    result: {
      grantedAccountGroupIds: core.accountGroupIds,
      preApproved: { [A_CHAIN]: [READ.id] },
    } satisfies DappConnectResult,
  }))
  await core.connect({ [A_CHAIN]: [READ.id, SIGN.id], [B_CHAIN]: [B_READ.id] })
  core.appEvents.length = 0

  const [session] = core.storedSessions()

  if (!session) throw new Error('The session was not stored.')

  return { ...core, sessionId: session.id }
}

test('the list shows each live session by host, with its chains, methods and policy', async () => {
  const { accountGroupIds, clock, dappSessions, sessionId } = await setup()

  expect(await dappSessions.list()).toEqual([
    {
      accountGroupIds,
      chains: [
        {
          chainId: A_CHAIN,
          events: ['accountsChanged', 'chainChanged', 'a_changed'],
          familyId: 'a',
          methods: [READ, SIGN],
          name: 'Chain A',
          preApproved: [READ.id],
        },
        {
          chainId: B_CHAIN,
          events: ['accountsChanged', 'chainChanged', 'b_changed'],
          familyId: 'b',
          methods: [B_READ],
          name: 'Chain B',
          preApproved: [],
        },
      ],
      connectedAt: clock.now(),
      expiresAt: expect.any(Number),
      iconUrl: TEST_REQUESTER.iconUrl,
      label: 'app.example.org',
      name: TEST_REQUESTER.name,
      sessionId,
      transport: TEST_TRANSPORT,
      url: TEST_ORIGIN,
      verification: 'verified',
    },
  ])
})

test('the list rejects with 4900 while locked', async () => {
  const { dappSessions, state } = await setup()

  state.model = null

  expect(await rejectionOf(dappSessions.list())).toMatchObject({ code: 4900 })
})

test('disconnecting an account keeps the session for the others, and the last one ends it', async () => {
  const { accountGroupIds, appEvents, dappSessions, notices, sessionId, sessionRef } = await setup()
  const [first, second] = accountGroupIds

  await dappSessions.revoke({ accountGroupId: first, sessionId })

  expect((await dappSessions.list())[0]?.accountGroupIds).toEqual([second])
  expect(notices).toEqual([{ session: sessionRef(), type: 'scopesChanged' }])

  await dappSessions.revoke({ accountGroupId: first, sessionId })

  expect(notices).toHaveLength(1)

  await dappSessions.revoke({ accountGroupId: second, sessionId })

  expect(await dappSessions.list()).toEqual([])
  expect(notices).toEqual([
    { session: sessionRef(), type: 'scopesChanged' },
    { session: sessionRef(), type: 'ended' },
  ])
  expect(appEvents).toEqual(['wallet_sessionChanged', 'wallet_sessionChanged'])
})

test('a policy change keeps only the pre-approvable methods of each chain family', async () => {
  const { appEvents, dappSessions, notices, sessionId, sessionRef } = await setup()

  await dappSessions.setPolicy({
    preApproved: { [A_CHAIN]: [SIGN.id], [B_CHAIN]: [B_READ.id, READ.id] },
    sessionId,
  })

  expect((await dappSessions.list())[0]?.chains.map(chain => chain.preApproved)).toEqual([
    [],
    [B_READ.id],
  ])
  expect(notices).toEqual([{ session: sessionRef(), type: 'scopesChanged' }])
  expect(appEvents).toEqual(['wallet_sessionChanged'])

  await dappSessions.setPolicy({ preApproved: { [A_CHAIN]: [] }, sessionId })

  expect(notices).toHaveLength(1)
})
