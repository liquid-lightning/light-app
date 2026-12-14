import { expect, test } from 'bun:test'

import { AccountRegistry } from '../accounts/account-registry/AccountRegistry'
import type { AccountModelState } from '../accounts/account-registry/model/account-model'
import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { WalletEventName } from '../ports'
import { createManualClock } from '../testing/memoryPorts'
import { rejectionOf } from '../testing/rejection'
import { createDappSessions } from './dappSessions'

const ORIGIN = 'https://app.example.org'

function setup() {
  const clock = createManualClock()
  const registry = new AccountRegistry({ clock, crypto })
  const root = registry.createLocalRootAccountModel().accountModel
  const [walletId] = Object.values(root.accountGroups).map(group => group.walletId)

  if (!walletId) throw new Error('The root model has no wallet.')

  const { accountModel: withSecond } = registry.createNextAccountGroup({
    accountModel: root,
    walletId,
  })
  const accountGroupIds = Object.values(withSecond.accountGroups).map(group => group.id)
  const { accountModel, dappSession } = registry.grantDappSession({
    accountModel: withSecond,
    origin: ORIGIN,
    scope: {
      accountGroupIds,
      chainAccountIds: [],
      chains: ['liquid:testnet'],
      events: ['accountsChanged'],
      methods: { getBalance: false, signPset: false },
    },
  })
  const state: { model: AccountModelState | null } = { model: accountModel }
  const emitted: WalletEventName[] = []
  const sessions = createDappSessions({
    events: { emit: event => emitted.push(event) },
    getAccountModel: () => state.model,
    registry,
    updateAccountModel: async update => {
      if (!state.model) throw new Error('locked')

      state.model = update(state.model)

      return state.model
    },
  })

  return { accountGroupIds, emitted, sessionId: dappSession.id, sessions, state }
}

test('the list shows each session by host, with its accounts and method policy', async () => {
  const { accountGroupIds, sessionId, sessions } = setup()

  expect(await sessions.list()).toEqual([
    {
      accountGroupIds,
      chains: ['liquid:testnet'],
      connectedAt: expect.any(Number),
      events: ['accountsChanged'],
      label: 'app.example.org',
      methodPolicy: { getBalance: false, signPset: false },
      methods: ['getBalance', 'signPset'],
      sessionId,
      url: ORIGIN,
    },
  ])
})

test('the list rejects with 4900 while locked', async () => {
  const { sessions, state } = setup()

  state.model = null

  expect(await rejectionOf(sessions.list())).toMatchObject({ code: 4900 })
})

test('disconnecting an account keeps the session for the others, and the last one removes it', async () => {
  const { accountGroupIds, emitted, sessionId, sessions } = setup()
  const [first, second] = accountGroupIds as [AccountGroupId, AccountGroupId]

  await sessions.revoke({ accountGroupId: first, sessionId })

  expect((await sessions.list())[0]?.accountGroupIds).toEqual([second])
  expect(emitted).toEqual(['accountsChanged'])

  await sessions.revoke({ accountGroupId: first, sessionId })

  expect(emitted).toEqual(['accountsChanged'])

  await sessions.revoke({ accountGroupId: second, sessionId })

  expect(await sessions.list()).toEqual([])
  expect(emitted).toEqual(['accountsChanged', 'accountsChanged', 'wallet_sessionChanged'])
})

test('a policy change lets only reads run without asking', async () => {
  const { emitted, sessionId, sessions } = setup()

  await sessions.setPolicy({ methods: { getBalance: true, signPset: true }, sessionId })

  expect((await sessions.list())[0]?.methodPolicy).toEqual({ getBalance: true, signPset: false })
  expect(emitted).toEqual(['wallet_sessionChanged'])

  await sessions.setPolicy({ methods: { signPset: true }, sessionId })

  expect(emitted).toEqual(['wallet_sessionChanged'])
})
