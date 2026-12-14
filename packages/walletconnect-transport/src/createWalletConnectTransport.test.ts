import { describe, expect, mock, test } from 'bun:test'

import type { WalletKitTypes } from '@reown/walletkit'
import type { Logger } from '@repo/logger'
import {
  type DappAuthorization,
  DappAuthorizationError,
  type DappSessionGrant,
  type DappSessionNotice,
} from '@repo/wallet-core'
import type { PendingRequestTypes, ProposalTypes, SessionTypes, Verify } from '@walletconnect/types'
import { isConformingNamespaces, isValidNamespaces } from '@walletconnect/utils'

import {
  createWalletConnectTransport,
  WALLETCONNECT_TRANSPORT,
  type WalletKitPort,
} from './createWalletConnectTransport'

const NOW = 1_800_000_000_000
const DAY_SECONDS = 24 * 60 * 60
const LIQUID = 'bip122:liquidgenesis'
const LIQUID_TESTNET = 'bip122:liquidtestnet'
const DAPP_URL = 'https://dapp.example'

type Listener = (args: never) => void

/**
 * WalletKit as the transport sees it, recording every call. Like the SDK, it keeps proposals and
 * requests pending until they are answered and validates approvals as sign-client's
 * `isValidApprove` does.
 */
class FakeWalletKit {
  readonly listeners = new Map<string, Set<Listener>>()
  sessions: Record<string, SessionTypes.Struct> = {}
  readonly proposals = new Map<number, ProposalTypes.Struct>()
  pendingRequests: PendingRequestTypes.Struct[] = []
  readonly calls: { method: string; params: unknown }[] = []
  readonly failures = new Map<string, Error>()
  nextTopic = 'topic-1'

  /** The next call to `method` is recorded, then rejects with `error`. */
  failOnce(method: string, error: Error): void {
    this.failures.set(method, error)
  }

  private record(method: string, params: unknown): void {
    this.calls.push({ method, params })
    const failure = this.failures.get(method)

    if (failure) {
      this.failures.delete(method)

      throw failure
    }
  }

  propose(proposal: ProposalTypes.Struct, context: Verify.Context): void {
    this.proposals.set(proposal.id, proposal)
    this.emit('session_proposal', { id: proposal.id, params: proposal, verifyContext: context })
  }

  async approveSession(params: Parameters<WalletKitPort['approveSession']>[0]) {
    this.record('approveSession', params)
    const proposal = this.proposals.get(params.id)

    if (!proposal) throw new Error(`No matching key. proposal id: ${params.id}`)

    const invalid =
      isValidNamespaces(params.namespaces, 'approve()') ??
      isConformingNamespaces(proposal.requiredNamespaces, params.namespaces, 'approve()')

    if (invalid) throw new Error(invalid.message)

    const approvedKeys = new Set(Object.keys(params.namespaces))

    for (const key of Object.keys(params.scopedProperties ?? {})) {
      if (!approvedKeys.has(key.split(':')[0] ?? '')) {
        throw new Error(`Scoped properties must be a subset of approved namespaces: ${key}`)
      }
    }

    this.proposals.delete(params.id)
    const session = sessionStruct(this.nextTopic, NOW / 1000 + 7 * DAY_SECONDS, params.namespaces)

    this.sessions[session.topic] = session

    return session
  }

  on(event: string, listener: Listener): this {
    const set = this.listeners.get(event) ?? new Set()

    set.add(listener)
    this.listeners.set(event, set)

    return this
  }

  off(event: string, listener: Listener): this {
    this.listeners.get(event)?.delete(listener)

    return this
  }

  emit<E extends WalletKitTypes.Event>(event: E, args: WalletKitTypes.EventArguments[E]): void {
    for (const listener of this.listeners.get(event) ?? []) (listener as (a: unknown) => void)(args)
  }

  async pair(params: { uri: string }) {
    this.record('pair', params)
  }

  async rejectSession(params: { id: number }) {
    this.record('rejectSession', params)
    this.proposals.delete(params.id)
  }

  async respondSessionRequest(params: { response: { id: number } }) {
    this.record('respondSessionRequest', params)
    this.pendingRequests = this.pendingRequests.filter(({ id }) => id !== params.response.id)
  }

  async emitSessionEvent(params: unknown) {
    this.calls.push({ method: 'emitSessionEvent', params })
  }

  async updateSession(params: unknown) {
    this.calls.push({ method: 'updateSession', params })

    return { acknowledged: async () => {} }
  }

  async extendSession(params: unknown) {
    this.calls.push({ method: 'extendSession', params })

    return { acknowledged: async () => {} }
  }

  async disconnectSession(params: { topic: string }) {
    this.calls.push({ method: 'disconnectSession', params })
    delete this.sessions[params.topic]
  }

  getActiveSessions() {
    return this.sessions
  }

  getPendingSessionProposals() {
    return [...this.proposals.values()]
  }

  getPendingSessionRequests() {
    return this.pendingRequests
  }

  callsTo(method: string): unknown[] {
    return this.calls.filter(call => call.method === method).map(call => call.params)
  }
}

function sessionStruct(
  topic: string,
  expiry: number,
  namespaces: SessionTypes.Namespaces = {},
): SessionTypes.Struct {
  return {
    expiry,
    namespaces,
    peer: { metadata: { description: '', icons: [], name: 'Dapp', url: DAPP_URL }, publicKey: '' },
    topic,
  } as unknown as SessionTypes.Struct
}

function verifyContext(
  validation: Verify.Context['verified']['validation'],
  origin = DAPP_URL,
  isScam?: boolean,
): Verify.Context {
  return {
    verified: { origin, validation, verifyUrl: '', ...(isScam === undefined ? {} : { isScam }) },
  }
}

function proposal(
  id: number,
  namespaces: Pick<ProposalTypes.Struct, 'optionalNamespaces' | 'requiredNamespaces'>,
): ProposalTypes.Struct {
  return {
    expiryTimestamp: NOW / 1000 + 300,
    id,
    pairingTopic: 'pairing',
    proposer: {
      metadata: {
        description: '',
        icons: ['https://dapp.example/icon.png'],
        name: 'Example',
        url: DAPP_URL,
      },
      publicKey: '',
    },
    relays: [],
    ...namespaces,
  }
}

function request(
  id: number,
  context: Verify.Context = verifyContext('VALID'),
  topic = 'topic-1',
): PendingRequestTypes.Struct {
  return {
    id,
    params: {
      chainId: LIQUID,
      request: { method: 'liquid_getAddresses', params: { index: 0 } },
    },
    topic,
    verifyContext: context,
  }
}

const GRANT: DappSessionGrant = {
  expiresAt: NOW + 30 * DAY_SECONDS * 1000,
  scopedProperties: { [LIQUID]: { jetty_methodPolicy: { liquid_getAddresses: true } } },
  sessionScopes: {
    [LIQUID]: {
      accounts: [`${LIQUID}:account0`],
      methods: ['liquid_getAddresses', 'liquid_signPset'],
      notifications: ['accountsChanged'],
    },
    [LIQUID_TESTNET]: {
      accounts: [`${LIQUID_TESTNET}:account0`],
      methods: ['liquid_getAddresses'],
      notifications: ['accountsChanged', 'chainChanged'],
    },
  },
}

// The transport handles WalletKit events without exposing a promise; a zero-delay task runs once
// every pending promise continuation has, so the handlers have done all they can.
const flush = () => new Promise(resolve => setTimeout(resolve, 0))

function setup({ unlocked = true }: { unlocked?: boolean } = {}) {
  const walletKit = new FakeWalletKit()
  const noticeListeners = new Set<(notice: DappSessionNotice) => void>()
  const commit = mock(async (_sessionId: string) => {})
  const dapps = {
    createSession: mock(async (_input: Parameters<DappAuthorization['createSession']>[0]) => ({
      ...GRANT,
      commit,
    })),
    getSession: mock(
      async (
        _input: Parameters<DappAuthorization['getSession']>[0],
      ): Promise<DappSessionGrant | null> => GRANT,
    ),
    invokeMethod: mock(
      async (_input: Parameters<DappAuthorization['invokeMethod']>[0]): Promise<unknown> => ({
        ok: true,
      }),
    ),
    listSessions: mock(async (_input: { transport: string }) => [
      {
        expiresAt: GRANT.expiresAt,
        session: { id: 'topic-1', transport: WALLETCONNECT_TRANSPORT },
      },
    ]),
    revokeSession: mock(async (_input: Parameters<DappAuthorization['revokeSession']>[0]) => ({
      revoked: true,
    })),
    subscribe: (listener: (notice: DappSessionNotice) => void) => {
      noticeListeners.add(listener)

      return () => {
        noticeListeners.delete(listener)
      }
    },
  } satisfies DappAuthorization
  const errors: unknown[] = []
  const logger: Logger = {
    child: () => logger,
    debug: () => {},
    error: (_message, error) => {
      errors.push(error)
    },
    event: () => {},
    info: () => {},
    warn: () => {},
  }
  const transport = createWalletConnectTransport({
    clock: { now: () => NOW },
    dapps,
    isUnlocked: () => unlocked,
    logger,
    walletKit: walletKit as unknown as WalletKitPort,
  })

  transport.start()

  const notify = (notice: DappSessionNotice) => {
    for (const listener of noticeListeners) listener(notice)
  }

  return { commit, dapps, errors, noticeListeners, notify, transport, walletKit }
}

const EMPTY_NAMESPACES = { optionalNamespaces: {}, requiredNamespaces: {} }

describe('session proposals', () => {
  test('approves per-chain inline namespaces the SDK accepts and commits the topic', async () => {
    const { commit, dapps, walletKit } = setup()

    walletKit.propose(
      proposal(1, {
        optionalNamespaces: {
          [LIQUID_TESTNET]: { events: ['chainChanged'], methods: ['liquid_getAddresses'] },
        },
        requiredNamespaces: {
          bip122: {
            chains: [LIQUID, LIQUID_TESTNET],
            events: ['accountsChanged'],
            methods: ['liquid_getAddresses'],
          },
        },
      }),
      verifyContext('VALID'),
    )
    await flush()

    expect(dapps.createSession.mock.calls[0]?.[0]).toEqual({
      params: {
        optionalScopes: {
          [LIQUID_TESTNET]: { methods: ['liquid_getAddresses'], notifications: ['chainChanged'] },
        },
        requiredScopes: {
          [LIQUID]: { methods: ['liquid_getAddresses'], notifications: ['accountsChanged'] },
          [LIQUID_TESTNET]: {
            methods: ['liquid_getAddresses'],
            notifications: ['accountsChanged'],
          },
        },
      },
      requester: {
        iconUrl: 'https://dapp.example/icon.png',
        name: 'Example',
        origin: DAPP_URL,
        verification: 'verified',
      },
      transport: WALLETCONNECT_TRANSPORT,
    })
    expect(walletKit.callsTo('approveSession')).toEqual([
      {
        id: 1,
        namespaces: {
          [LIQUID]: {
            accounts: [`${LIQUID}:account0`],
            chains: [LIQUID],
            events: ['accountsChanged'],
            methods: ['liquid_getAddresses', 'liquid_signPset'],
          },
          [LIQUID_TESTNET]: {
            accounts: [`${LIQUID_TESTNET}:account0`],
            chains: [LIQUID_TESTNET],
            events: ['accountsChanged', 'chainChanged'],
            methods: ['liquid_getAddresses'],
          },
        },
      },
    ])
    expect(commit.mock.calls).toEqual([['topic-1']])
  })

  test('reads inline-key namespaces, flags an invalid origin and falls back to the dApp url', async () => {
    const { dapps, walletKit } = setup()

    walletKit.propose(
      proposal(2, {
        optionalNamespaces: {
          [LIQUID_TESTNET]: { events: [], methods: ['liquid_getAddresses'] },
        },
        requiredNamespaces: {
          [LIQUID]: { events: ['accountsChanged'], methods: ['liquid_getAddresses'] },
        },
      }),
      verifyContext('INVALID', ''),
    )
    await flush()

    const input = dapps.createSession.mock.calls[0]?.[0]

    expect(input?.params).toEqual({
      optionalScopes: {
        [LIQUID_TESTNET]: { methods: ['liquid_getAddresses'], notifications: [] },
      },
      requiredScopes: {
        [LIQUID]: { methods: ['liquid_getAddresses'], notifications: ['accountsChanged'] },
      },
    })
    expect(input?.requester).toMatchObject({ origin: DAPP_URL, verification: 'mismatch' })
  })

  test('refuses a site flagged as a scam without asking', async () => {
    const { dapps, walletKit } = setup()

    walletKit.propose(proposal(3, EMPTY_NAMESPACES), verifyContext('VALID', DAPP_URL, true))
    await flush()

    expect(dapps.createSession).not.toHaveBeenCalled()
    expect(walletKit.callsTo('rejectSession')).toEqual([
      { id: 3, reason: expect.objectContaining({ code: 5000 }) },
    ])
  })

  test('a flagged proposal whose rejection failed is rejected again on resume, never shown', async () => {
    const { dapps, transport, walletKit } = setup()

    walletKit.failOnce('rejectSession', new Error('Relay unreachable'))
    walletKit.propose(proposal(8, EMPTY_NAMESPACES), verifyContext('VALID', DAPP_URL, true))
    await flush()
    await transport.resume()
    await flush()

    expect(dapps.createSession).not.toHaveBeenCalled()
    expect(walletKit.callsTo('rejectSession')).toEqual([
      { id: 8, reason: expect.objectContaining({ code: 5000 }) },
      { id: 8, reason: expect.objectContaining({ code: 5000 }) },
    ])
    expect(walletKit.proposals.size).toBe(0)
  })

  test('maps core refusals to SDK reasons', async () => {
    const { dapps, walletKit } = setup()

    dapps.createSession.mockImplementationOnce(async () => {
      throw new DappAuthorizationError(4001, 'User rejected the connection request.')
    })
    dapps.createSession.mockImplementationOnce(async () => {
      throw new DappAuthorizationError(5100, 'None of the requested chains are supported.')
    })

    for (const id of [4, 5]) {
      walletKit.propose(proposal(id, EMPTY_NAMESPACES), verifyContext('VALID'))
      await flush()
    }

    expect(walletKit.callsTo('rejectSession')).toEqual([
      { id: 4, reason: expect.objectContaining({ code: 5000 }) },
      { id: 5, reason: expect.objectContaining({ code: 5100 }) },
    ])
    expect(walletKit.callsTo('approveSession')).toEqual([])
  })

  test('a required namespace the grant does not cover is rejected as unsupported, not approved', async () => {
    const { commit, dapps, walletKit } = setup()

    walletKit.propose(
      proposal(9, {
        optionalNamespaces: {
          [LIQUID]: { events: [], methods: ['liquid_getAddresses'] },
        },
        requiredNamespaces: {
          eip155: { chains: ['eip155:1'], events: [], methods: ['eth_sendTransaction'] },
        },
      }),
      verifyContext('VALID'),
    )
    await flush()

    expect(dapps.createSession.mock.calls[0]?.[0].params.requiredScopes).toEqual({
      'eip155:1': { methods: ['eth_sendTransaction'], notifications: [] },
    })
    expect(walletKit.callsTo('approveSession')).toEqual([])
    expect(commit).not.toHaveBeenCalled()
    expect(walletKit.callsTo('rejectSession')).toEqual([
      { id: 9, reason: expect.objectContaining({ code: 5100 }) },
    ])
  })

  test('commits nothing when the approval fails', async () => {
    const { commit, walletKit } = setup()

    walletKit.failOnce('approveSession', new Error('Proposal expired'))
    walletKit.propose(proposal(6, EMPTY_NAMESPACES), verifyContext('VALID'))
    await flush()

    expect(commit).not.toHaveBeenCalled()
    expect(walletKit.callsTo('rejectSession')).toEqual([
      { id: 6, reason: expect.objectContaining({ code: 7000 }) },
    ])
  })

  test('a request arriving during the approval waits for the commit', async () => {
    const { commit, dapps, walletKit } = setup()
    const committed = Promise.withResolvers<void>()

    commit.mockImplementationOnce(() => committed.promise)
    walletKit.propose(proposal(7, EMPTY_NAMESPACES), verifyContext('VALID'))
    await flush()
    walletKit.emit('session_request', request(70))
    await flush()

    expect(dapps.invokeMethod).not.toHaveBeenCalled()

    committed.resolve()
    await flush()

    expect(dapps.invokeMethod).toHaveBeenCalledTimes(1)
  })
})

describe('session requests', () => {
  test('answers with the core result', async () => {
    const { dapps, walletKit } = setup()

    walletKit.sessions['topic-1'] = sessionStruct('topic-1', NOW / 1000 + 7 * DAY_SECONDS)
    walletKit.emit('session_request', request(10))
    await flush()

    expect(dapps.invokeMethod.mock.calls[0]?.[0]).toEqual({
      chainId: LIQUID,
      request: { method: 'liquid_getAddresses', params: { index: 0 } },
      requester: { name: 'Dapp', origin: DAPP_URL, verification: 'verified' },
      session: { id: 'topic-1', transport: WALLETCONNECT_TRANSPORT },
    })
    expect(walletKit.callsTo('respondSessionRequest')).toEqual([
      { response: { id: 10, jsonrpc: '2.0', result: { ok: true } }, topic: 'topic-1' },
    ])
  })

  test("passes the core's JSON-RPC error through unchanged", async () => {
    const { dapps, errors, walletKit } = setup()

    dapps.invokeMethod.mockImplementationOnce(async () => {
      throw new DappAuthorizationError(4100, 'No session.', { reason: 'expired' })
    })
    walletKit.emit('session_request', request(11))
    await flush()

    expect(walletKit.callsTo('respondSessionRequest')).toEqual([
      {
        response: {
          error: { code: 4100, data: { reason: 'expired' }, message: 'No session.' },
          id: 11,
          jsonrpc: '2.0',
        },
        topic: 'topic-1',
      },
    ])
    expect(errors).toEqual([])
  })

  test('answers an unexpected failure with -32603 and logs it without leaking it', async () => {
    const { dapps, errors, walletKit } = setup()
    const failure = new Error('ENOENT /private/vault.db')

    dapps.invokeMethod.mockImplementationOnce(async () => {
      throw failure
    })
    walletKit.emit('session_request', request(12))
    await flush()

    const [answer] = walletKit.callsTo('respondSessionRequest')

    expect(answer).toEqual({
      response: { error: { code: -32603, message: 'Internal error' }, id: 12, jsonrpc: '2.0' },
      topic: 'topic-1',
    })
    expect(JSON.stringify(answer)).not.toContain('vault')
    expect(errors).toEqual([failure])
  })

  test('refuses a request from a site flagged as a scam', async () => {
    const { dapps, walletKit } = setup()

    walletKit.emit('session_request', request(13, verifyContext('VALID', DAPP_URL, true)))
    await flush()

    expect(dapps.invokeMethod).not.toHaveBeenCalled()
    expect(walletKit.callsTo('respondSessionRequest')).toEqual([
      {
        response: { error: expect.objectContaining({ code: 4100 }), id: 13, jsonrpc: '2.0' },
        topic: 'topic-1',
      },
    ])
  })

  test('a request whose respond failed is answered again with the stored answer, not run twice', async () => {
    const { dapps, transport, walletKit } = setup()

    walletKit.failOnce('respondSessionRequest', new Error('Relay unreachable'))
    walletKit.pendingRequests = [request(14)]
    walletKit.emit('session_request', request(14))
    await flush()
    await transport.resume()
    await flush()

    const answer = {
      response: { id: 14, jsonrpc: '2.0', result: { ok: true } },
      topic: 'topic-1',
    }

    expect(dapps.invokeMethod).toHaveBeenCalledTimes(1)
    expect(walletKit.callsTo('respondSessionRequest')).toEqual([answer, answer])
    expect(walletKit.pendingRequests).toEqual([])
  })
})

describe('dApp and core session changes', () => {
  test('a session the dApp ended is revoked in the core', async () => {
    const { dapps, walletKit } = setup()

    walletKit.emit('session_delete', { id: 1, topic: 'topic-1' })
    await flush()

    expect(dapps.revokeSession.mock.calls).toEqual([
      [{ session: { id: 'topic-1', transport: WALLETCONNECT_TRANSPORT } }],
    ])
  })

  test('core notices become session events, updates and disconnects', async () => {
    const { dapps, notify, walletKit } = setup()
    const session = { id: 'topic-1', transport: WALLETCONNECT_TRANSPORT }

    notify({ chainId: LIQUID, data: ['a'], name: 'accountsChanged', session, type: 'event' })
    notify({ session, type: 'scopesChanged' })
    notify({ session: { id: 'other', transport: 'injected' }, type: 'ended' })
    await flush()

    expect(walletKit.callsTo('emitSessionEvent')).toEqual([
      { chainId: LIQUID, event: { data: ['a'], name: 'accountsChanged' }, topic: 'topic-1' },
    ])
    expect(walletKit.callsTo('updateSession')).toEqual([
      {
        namespaces: expect.objectContaining({
          [LIQUID]: expect.objectContaining({ chains: [LIQUID] }),
        }),
        topic: 'topic-1',
      },
    ])
    expect(walletKit.callsTo('disconnectSession')).toEqual([])

    dapps.getSession.mockImplementationOnce(async () => null)
    notify({ session, type: 'scopesChanged' })
    notify({ session: { id: 'topic-2', transport: WALLETCONNECT_TRANSPORT }, type: 'ended' })
    await flush()

    // Sessions do not wait for each other, so their disconnects may come in either order.
    const disconnects = walletKit.callsTo('disconnectSession')

    expect(disconnects).toHaveLength(2)
    expect(disconnects).toContainEqual({
      reason: expect.objectContaining({ code: 6000 }),
      topic: 'topic-1',
    })
    expect(disconnects).toContainEqual({
      reason: expect.objectContaining({ code: 6000 }),
      topic: 'topic-2',
    })
  })

  test('stop unsubscribes from WalletKit and the core', async () => {
    const { dapps, noticeListeners, transport, walletKit } = setup()

    transport.stop()
    walletKit.emit('session_request', request(20))
    await flush()

    expect(dapps.invokeMethod).not.toHaveBeenCalled()
    expect(noticeListeners.size).toBe(0)
  })
})

describe('resume', () => {
  test('reconciles both ways and extends sessions close to expiry', async () => {
    const { dapps, transport, walletKit } = setup()
    const live = (id: string) => ({
      expiresAt: GRANT.expiresAt,
      session: { id, transport: WALLETCONNECT_TRANSPORT },
    })

    walletKit.sessions = {
      ending: sessionStruct('ending', NOW / 1000 + 6 * DAY_SECONDS - 60),
      fresh: sessionStruct('fresh', NOW / 1000 + 6 * DAY_SECONDS + 60),
      orphan: sessionStruct('orphan', NOW / 1000 + 7 * DAY_SECONDS),
    }
    dapps.listSessions.mockImplementationOnce(async () => [
      live('ending'),
      live('fresh'),
      live('lost'),
    ])

    await transport.resume()

    expect(walletKit.callsTo('disconnectSession')).toEqual([
      { reason: expect.objectContaining({ code: 6000 }), topic: 'orphan' },
    ])
    expect(walletKit.callsTo('extendSession')).toEqual([{ topic: 'ending' }])
    expect(dapps.revokeSession.mock.calls).toEqual([
      [{ session: { id: 'lost', transport: WALLETCONNECT_TRANSPORT } }],
    ])
  })

  test('handles a pending request once, however often it is seen', async () => {
    const { dapps, transport, walletKit } = setup()
    const answer = Promise.withResolvers<unknown>()

    dapps.invokeMethod.mockImplementationOnce(() => answer.promise)
    walletKit.pendingRequests = [request(30)]
    walletKit.emit('session_request', request(30))
    await transport.resume()
    await transport.resume()
    answer.resolve('done')
    await flush()

    expect(dapps.invokeMethod).toHaveBeenCalledTimes(1)
    expect(walletKit.callsTo('respondSessionRequest')).toHaveLength(1)
  })

  test('handles pending proposals the SDK did not re-emit', async () => {
    const { dapps, transport, walletKit } = setup()

    walletKit.proposals.set(
      40,
      proposal(40, {
        optionalNamespaces: {},
        requiredNamespaces: { [LIQUID]: { events: [], methods: ['liquid_getAddresses'] } },
      }),
    )
    await transport.resume()
    await flush()

    expect(dapps.createSession.mock.calls[0]?.[0].requester).toMatchObject({
      origin: DAPP_URL,
      verification: 'unverified',
    })
  })

  test('while locked it leaves sessions and proposals alone but hands requests to the core', async () => {
    const { dapps, transport, walletKit } = setup({ unlocked: false })

    walletKit.proposals.set(50, proposal(50, EMPTY_NAMESPACES))
    walletKit.pendingRequests = [request(51)]
    await transport.resume()
    await flush()

    expect(dapps.listSessions).not.toHaveBeenCalled()
    expect(dapps.createSession).not.toHaveBeenCalled()
    expect(dapps.invokeMethod).toHaveBeenCalledTimes(1)
  })
})
