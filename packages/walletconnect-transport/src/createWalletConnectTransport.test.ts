import { describe, expect, mock, test } from 'bun:test'

import type { WalletKitTypes } from '@reown/walletkit'
import type { Logger } from '@repo/logger'
import {
  type DappNotification,
  type DappProvider,
  type DappRequest,
  type DappRequestContext,
  WALLET_RPC_ERROR_CODES,
  WALLET_RPC_ERROR_REASONS,
  WalletRpcError,
} from '@repo/wallet-core'
import type { Caip217Scopes } from '@repo/wallet-rpc'
import { SESSION_EXPIRY } from '@walletconnect/sign-client'
import { ONE_DAY } from '@walletconnect/time'
import type { PendingRequestTypes, ProposalTypes, SessionTypes, Verify } from '@walletconnect/types'
import { getSdkError, isConformingNamespaces, isValidNamespaces } from '@walletconnect/utils'

import { createWalletConnectTransport, type WalletKitPort } from './createWalletConnectTransport'

const NOW = 1_800_000_000_000
const NOW_SECONDS = NOW / 1000
const LIQUID = 'bip122:liquidgenesis'
const LIQUID_TESTNET = 'bip122:liquidtestnet'
const DAPP_URL = 'https://dapp.example'
const SESSION_ID = 'session-1'
const ACCOUNT = `${LIQUID}:lq1qqexampleaddress`

type Listener = (args: never) => void

/**
 * WalletKit as the transport sees it, recording every call. Like the SDK, it keeps proposals and
 * requests pending until they are answered, validates approvals as sign-client's
 * `isValidApprove` does and stores `sessionProperties` on the session.
 */
class FakeWalletKit {
  readonly listeners = new Map<string, Set<Listener>>()
  sessions: Record<string, SessionTypes.Struct> = {}
  readonly proposals = new Map<number, ProposalTypes.Struct>()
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

    this.proposals.delete(params.id)
    const session = sessionStruct(
      this.nextTopic,
      NOW_SECONDS + SESSION_EXPIRY,
      params.sessionProperties?.sessionId ?? null,
      params.namespaces,
    )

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
  }

  async emitSessionEvent(params: unknown) {
    this.record('emitSessionEvent', params)
  }

  async updateSession(params: unknown) {
    this.record('updateSession', params)

    return { acknowledged: async () => {} }
  }

  async extendSession(params: unknown) {
    this.record('extendSession', params)

    return { acknowledged: async () => {} }
  }

  async disconnectSession(params: { topic: string }) {
    this.record('disconnectSession', params)
    delete this.sessions[params.topic]
  }

  getActiveSessions() {
    return this.sessions
  }

  getPendingSessionProposals() {
    return [...this.proposals.values()]
  }

  callsTo(method: string): unknown[] {
    return this.calls.filter(call => call.method === method).map(call => call.params)
  }
}

function sessionStruct(
  topic: string,
  expiry: number,
  sessionId: string | null = SESSION_ID,
  namespaces: SessionTypes.Namespaces = {},
): SessionTypes.Struct {
  return {
    expiry,
    namespaces,
    peer: { metadata: { description: '', icons: [], name: 'Dapp', url: DAPP_URL }, publicKey: '' },
    topic,
    ...(sessionId === null ? {} : { sessionProperties: { sessionId } }),
  } as unknown as SessionTypes.Struct
}

function verifyContext(isScam?: boolean): Verify.Context {
  return {
    verified: {
      origin: DAPP_URL,
      validation: 'VALID',
      verifyUrl: '',
      ...(isScam === undefined ? {} : { isScam }),
    },
  }
}

function proposal(
  id: number,
  namespaces: Pick<ProposalTypes.Struct, 'optionalNamespaces' | 'requiredNamespaces'> = {
    optionalNamespaces: {},
    requiredNamespaces: { [LIQUID]: { events: [], methods: ['liquid_getAddresses'] } },
  },
): ProposalTypes.Struct {
  return {
    expiryTimestamp: NOW_SECONDS + 300,
    id,
    pairingTopic: 'pairing',
    proposer: {
      metadata: { description: '', icons: [], name: 'Example', url: DAPP_URL },
      publicKey: '',
    },
    relays: [],
    ...namespaces,
  }
}

function request(
  id: number,
  context = verifyContext(),
  topic = 'topic-1',
): PendingRequestTypes.Struct {
  return {
    id,
    params: { chainId: LIQUID, request: { method: 'liquid_getAddresses', params: { index: 0 } } },
    topic,
    verifyContext: context,
  }
}

const GRANTED_SCOPES: Caip217Scopes = {
  [LIQUID]: {
    accounts: [ACCOUNT],
    methods: ['liquid_getAddresses'],
    notifications: ['accountsChanged'],
  },
}

const rpcError = (code: number) =>
  new WalletRpcError(code as never, 'refused', WALLET_RPC_ERROR_REASONS.USER_REJECTED)

/** A provider call that stays pending until its signal aborts, then rejects like the core. */
function untilAborted(signal: AbortSignal | undefined): Promise<never> {
  const { promise, reject } = Promise.withResolvers<never>()

  signal?.addEventListener('abort', () => reject(rpcError(WALLET_RPC_ERROR_CODES.USER_REJECTED)))

  return promise
}

// Handlers run without exposing a promise; a zero-delay task runs after every pending
// continuation, so the handlers have done all they can.
const flush = () => new Promise(resolve => setTimeout(resolve, 0))

type Handler = (request: DappRequest, context: DappRequestContext | undefined) => Promise<unknown>

function setup({
  sessions = {},
  unlocked = true,
}: { sessions?: Record<string, SessionTypes.Struct>; unlocked?: boolean } = {}) {
  const walletKit = new FakeWalletKit()

  walletKit.sessions = sessions

  const listeners = new Set<(notification: DappNotification) => void>()
  const handlers: Record<string, Handler> = {
    wallet_createSession: async () => ({ scopes: GRANTED_SCOPES, sessionId: SESSION_ID }),
    wallet_invokeMethod: async () => ({
      chainId: LIQUID,
      result: { method: 'liquid_getAddresses', result: ['lq1'] },
      sessionId: SESSION_ID,
    }),
    wallet_revokeSession: async () => true,
  }
  const request = mock((dappRequest: DappRequest, context?: DappRequestContext) =>
    handlers[dappRequest.method]!(dappRequest, context),
  )
  const listSessions = mock(async () => [{ expiresAt: NOW + 1, sessionId: SESSION_ID }])
  const dapps = {
    listSessions,
    request,
    subscribe: listener => {
      listeners.add(listener)

      return () => {
        listeners.delete(listener)
      }
    },
  } as DappProvider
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
    namespaces: ['bip122'],
    walletKit: walletKit as unknown as WalletKitPort,
  })

  transport.start()

  const notify = (notification: DappNotification) => {
    for (const listener of listeners) listener(notification)
  }
  const callsOf = (method: string) =>
    request.mock.calls.filter(([dappRequest]) => dappRequest.method === method)

  return { callsOf, errors, handlers, listSessions, notify, request, transport, walletKit }
}

describe('session proposals', () => {
  test('maps namespaces to chain-keyed scopes and approves with the session id', async () => {
    const { callsOf, walletKit } = setup()

    walletKit.propose(
      {
        ...proposal(1, {
          optionalNamespaces: {
            [LIQUID_TESTNET]: { events: ['chainChanged'], methods: ['liquid_getAddresses'] },
          },
          requiredNamespaces: {
            bip122: {
              chains: [LIQUID],
              events: ['accountsChanged'],
              methods: ['liquid_getAddresses'],
            },
          },
        }),
        sessionProperties: { capabilities: '{}' },
      },
      verifyContext(),
    )
    await flush()

    const [[createRequest, context]] = callsOf('wallet_createSession') as [
      [DappRequest, DappRequestContext],
    ]

    expect(createRequest.params).toEqual({
      properties: { capabilities: '{}' },
      scopes: {
        [LIQUID]: { methods: ['liquid_getAddresses'], notifications: ['accountsChanged'] },
        [LIQUID_TESTNET]: {
          methods: ['liquid_getAddresses'],
          notifications: ['chainChanged'],
        },
      },
    })
    expect(context.requester).toEqual({
      metadata: { description: '', icons: [], name: 'Example', url: DAPP_URL },
      verified: verifyContext().verified,
    })
    // The validating double accepted the chain-keyed namespaces against the bare required key.
    expect(walletKit.callsTo('rejectSession')).toEqual([])
    expect(walletKit.callsTo('approveSession')).toEqual([
      {
        id: 1,
        namespaces: {
          bip122: {
            accounts: [ACCOUNT],
            chains: [LIQUID],
            events: ['accountsChanged'],
            methods: ['liquid_getAddresses'],
          },
        },
        sessionProperties: { sessionId: SESSION_ID },
      },
    ])
  })

  test('grants one namespace key per CAIP-2 namespace with the union of its chains', async () => {
    const { handlers, walletKit } = setup()
    const testnetAccount = `${LIQUID_TESTNET}:tlq1qqexampleaddress`

    handlers.wallet_createSession = async () => ({
      scopes: {
        [LIQUID]: {
          accounts: [ACCOUNT],
          methods: ['liquid_getAddresses', 'liquid_signPset'],
          notifications: ['accountsChanged'],
        },
        [LIQUID_TESTNET]: {
          accounts: [testnetAccount],
          methods: ['liquid_getAddresses'],
          notifications: ['chainChanged'],
        },
      },
      sessionId: SESSION_ID,
    })
    walletKit.propose(proposal(1), verifyContext())
    await flush()

    expect(walletKit.callsTo('approveSession')).toMatchObject([
      {
        namespaces: {
          bip122: {
            accounts: [ACCOUNT, testnetAccount],
            chains: [LIQUID, LIQUID_TESTNET],
            events: ['accountsChanged', 'chainChanged'],
            methods: ['liquid_getAddresses', 'liquid_signPset'],
          },
        },
      },
    ])

    // The namespace lists the method, so the SDK lets the request through; the core refuses it on
    // the chain that was not granted it.
    handlers.wallet_invokeMethod = async () => {
      throw rpcError(WALLET_RPC_ERROR_CODES.UNAUTHORIZED)
    }
    walletKit.emit('session_request', {
      ...request(7),
      params: {
        chainId: LIQUID_TESTNET,
        request: { method: 'liquid_signPset', params: { pset: '' } },
      },
    })
    await flush()

    expect(walletKit.callsTo('respondSessionRequest')).toMatchObject([
      { response: { error: { code: WALLET_RPC_ERROR_CODES.UNAUTHORIZED }, id: 7 } },
    ])
  })

  test('refuses a flagged proposal without asking or saying why', async () => {
    const { callsOf, walletKit } = setup()

    walletKit.propose(proposal(1), verifyContext(true))
    await flush()

    expect(callsOf('wallet_createSession')).toEqual([])
    expect(walletKit.callsTo('rejectSession')).toEqual([
      { id: 1, reason: getSdkError('USER_REJECTED') },
    ])
  })

  test.each([
    [WALLET_RPC_ERROR_CODES.USER_REJECTED, 'USER_REJECTED'],
    [WALLET_RPC_ERROR_CODES.UNSUPPORTED_CHAINS, 'UNSUPPORTED_CHAINS'],
    [WALLET_RPC_ERROR_CODES.UNSUPPORTED_METHODS, 'UNSUPPORTED_METHODS'],
    [WALLET_RPC_ERROR_CODES.UNSUPPORTED_NOTIFICATIONS, 'UNSUPPORTED_EVENTS'],
    [WALLET_RPC_ERROR_CODES.UNAUTHORIZED, 'USER_REJECTED'],
  ] as const)('a provider refusal %p rejects with %s', async (code, key) => {
    const { handlers, walletKit } = setup()

    handlers.wallet_createSession = async () => {
      throw rpcError(code)
    }
    walletKit.propose(proposal(1), verifyContext())
    await flush()

    expect(walletKit.callsTo('rejectSession')).toEqual([{ id: 1, reason: getSdkError(key) }])
  })

  test('refuses a proposal requiring a namespace the wallet does not serve, without asking', async () => {
    const { callsOf, walletKit } = setup()

    walletKit.propose(
      proposal(1, {
        optionalNamespaces: {},
        requiredNamespaces: {
          [LIQUID]: { events: [], methods: ['liquid_getAddresses'] },
          eip155: { chains: ['eip155:1'], events: [], methods: ['eth_accounts'] },
        },
      }),
      verifyContext(),
    )
    await flush()

    expect(callsOf('wallet_createSession')).toEqual([])
    expect(walletKit.callsTo('rejectSession')).toEqual([
      { id: 1, reason: getSdkError('UNSUPPORTED_NAMESPACE_KEY') },
    ])
  })

  test('a proposal requiring only served namespaces reaches the provider', async () => {
    const { callsOf, walletKit } = setup()

    walletKit.propose(
      proposal(1, {
        optionalNamespaces: {},
        requiredNamespaces: {
          bip122: { chains: [LIQUID], events: [], methods: ['liquid_getAddresses'] },
        },
      }),
      verifyContext(),
    )
    await flush()

    expect(callsOf('wallet_createSession')).toHaveLength(1)
    expect(walletKit.callsTo('approveSession')).toHaveLength(1)
  })

  test('passes proposer metadata without icons through unchanged', async () => {
    const { callsOf, walletKit } = setup()
    // Peer metadata is whatever the dApp sent; `icons` may be missing despite its type.
    const metadata = {
      description: '',
      name: 'Example',
      url: DAPP_URL,
    } as ProposalTypes.Struct['proposer']['metadata']
    const base = proposal(1)

    walletKit.propose(
      {
        ...base,
        proposer: { ...base.proposer, metadata },
      },
      verifyContext(),
    )
    await flush()

    const [[, context]] = callsOf('wallet_createSession') as [[DappRequest, DappRequestContext]]

    expect(context.requester?.metadata).toEqual(metadata)
  })

  test('revokes the provider session when the approval fails', async () => {
    const { callsOf, walletKit } = setup()

    walletKit.failOnce('approveSession', new Error('relay down'))
    walletKit.propose(proposal(1), verifyContext())
    await flush()

    expect(callsOf('wallet_revokeSession').map(([dappRequest]) => dappRequest.params)).toEqual([
      { sessionId: SESSION_ID },
    ])
  })

  test('aborts the provider call when the proposal expires', async () => {
    const { handlers, walletKit } = setup()
    let signal: AbortSignal | undefined

    handlers.wallet_createSession = (_request, context) => {
      signal = context?.signal

      return untilAborted(signal)
    }
    walletKit.propose(proposal(1), verifyContext())
    await flush()
    walletKit.emit('proposal_expire', { id: 1 })
    await flush()

    expect(signal?.aborted).toBe(true)
    expect(walletKit.callsTo('rejectSession')).toEqual([])
  })
})

describe('session requests', () => {
  const ready = () => setup({ sessions: { 'topic-1': sessionStruct('topic-1', NOW_SECONDS) } })

  test('invokes the method on the session named by the topic and unwraps the result', async () => {
    const { callsOf, walletKit } = ready()

    walletKit.emit('session_request', request(7))
    await flush()

    expect(callsOf('wallet_invokeMethod').map(([dappRequest]) => dappRequest.params)).toEqual([
      {
        chainId: LIQUID,
        request: { method: 'liquid_getAddresses', params: { index: 0 } },
        sessionId: SESSION_ID,
      },
    ])
    expect(walletKit.callsTo('respondSessionRequest')).toEqual([
      { response: { id: 7, jsonrpc: '2.0', result: ['lq1'] }, topic: 'topic-1' },
    ])
  })

  test('answers a method error from the envelope and a coded rejection as JSON-RPC errors', async () => {
    const { handlers, walletKit } = ready()

    handlers.wallet_invokeMethod = async () => ({
      chainId: LIQUID,
      error: { code: 4001, message: 'User rejected' },
    })
    walletKit.emit('session_request', request(7))
    await flush()
    handlers.wallet_invokeMethod = async () => {
      throw rpcError(WALLET_RPC_ERROR_CODES.UNAUTHORIZED)
    }
    walletKit.emit('session_request', request(8))
    await flush()

    expect(walletKit.callsTo('respondSessionRequest')).toMatchObject([
      { response: { error: { code: 4001, message: 'User rejected' }, id: 7 } },
      {
        response: {
          error: { code: WALLET_RPC_ERROR_CODES.UNAUTHORIZED, message: 'refused' },
          id: 8,
        },
      },
    ])
  })

  test('hides unexpected failures behind an internal error and logs them', async () => {
    const { errors, handlers, walletKit } = ready()
    const failure = new Error('database closed')

    handlers.wallet_invokeMethod = async () => {
      throw failure
    }
    walletKit.emit('session_request', request(7))
    await flush()

    expect(walletKit.callsTo('respondSessionRequest')).toEqual([
      {
        response: { error: { code: -32603, message: 'Internal error' }, id: 7, jsonrpc: '2.0' },
        topic: 'topic-1',
      },
    ])
    expect(errors).toEqual([failure])
  })

  test('refuses a flagged request without calling the provider', async () => {
    const { callsOf, walletKit } = ready()

    walletKit.emit('session_request', request(7, verifyContext(true)))
    await flush()

    expect(callsOf('wallet_invokeMethod')).toEqual([])
    expect(walletKit.callsTo('respondSessionRequest')).toMatchObject([
      { response: { error: getSdkError('USER_REJECTED'), id: 7 } },
    ])
  })

  test('retries only the respond when the SDK emits a request again', async () => {
    const { callsOf, walletKit } = ready()

    walletKit.failOnce('respondSessionRequest', new Error('offline'))
    walletKit.emit('session_request', request(7))
    await flush()
    walletKit.emit('session_request', request(7))
    await flush()

    expect(callsOf('wallet_invokeMethod')).toHaveLength(1)
    expect(walletKit.callsTo('respondSessionRequest')).toHaveLength(2)
  })

  test('aborts the provider call when the request expires and answers nothing', async () => {
    const { handlers, walletKit } = ready()
    let signal: AbortSignal | undefined

    handlers.wallet_invokeMethod = (_request, context) => {
      signal = context?.signal

      return untilAborted(signal)
    }
    walletKit.emit('session_request', request(7))
    await flush()
    walletKit.emit('session_request_expire', { id: 7 })
    await flush()

    expect(signal?.aborted).toBe(true)
    expect(walletKit.callsTo('respondSessionRequest')).toEqual([])
  })

  test('the session id survives a restart through the SDK session store', async () => {
    const { callsOf, transport, walletKit } = setup()

    walletKit.propose(proposal(1), verifyContext())
    await flush()
    transport.stop()

    const restarted = setup({ sessions: walletKit.sessions })

    restarted.walletKit.emit('session_request', request(7))
    await flush()

    expect(callsOf('wallet_invokeMethod')).toEqual([])
    expect(
      restarted.callsOf('wallet_invokeMethod').map(([dappRequest]) => dappRequest.params),
    ).toMatchObject([{ sessionId: SESSION_ID }])
  })
})

describe('session changes', () => {
  const ready = () => setup({ sessions: { 'topic-1': sessionStruct('topic-1', NOW_SECONDS) } })

  test('a dApp deleting the session revokes it, even after the SDK dropped it', async () => {
    const { callsOf, walletKit } = ready()

    walletKit.sessions = {}
    walletKit.emit('session_delete', { id: 1, topic: 'topic-1' })
    await flush()

    expect(callsOf('wallet_revokeSession').map(([dappRequest]) => dappRequest.params)).toEqual([
      { sessionId: SESSION_ID },
    ])
  })

  test('wallet_notify becomes a session event on its chain', async () => {
    const { notify, walletKit } = ready()

    notify({
      method: 'wallet_notify',
      params: {
        notification: { method: 'accountsChanged', params: [ACCOUNT] },
        scope: LIQUID,
        sessionId: SESSION_ID,
      },
    })
    await flush()

    expect(walletKit.callsTo('emitSessionEvent')).toEqual([
      { chainId: LIQUID, event: { data: [ACCOUNT], name: 'accountsChanged' }, topic: 'topic-1' },
    ])
  })

  test('wallet_sessionChanged updates the namespaces, or disconnects when empty', async () => {
    const { notify, walletKit } = ready()

    notify({
      method: 'wallet_sessionChanged',
      params: { sessionId: SESSION_ID, sessionScopes: GRANTED_SCOPES },
    })
    notify({
      method: 'wallet_sessionChanged',
      params: { sessionId: SESSION_ID, sessionScopes: {} },
    })
    await flush()

    expect(walletKit.callsTo('updateSession')).toEqual([
      {
        namespaces: {
          bip122: {
            accounts: [ACCOUNT],
            chains: [LIQUID],
            events: ['accountsChanged'],
            methods: ['liquid_getAddresses'],
          },
        },
        topic: 'topic-1',
      },
    ])
    expect(walletKit.callsTo('disconnectSession')).toEqual([
      { reason: getSdkError('USER_DISCONNECTED'), topic: 'topic-1' },
    ])
  })
})

describe('resume', () => {
  test('disconnects sessions the provider does not know and revokes ones WalletKit lost', async () => {
    const { callsOf, listSessions, transport, walletKit } = setup({
      sessions: {
        legacy: sessionStruct('legacy', NOW_SECONDS + SESSION_EXPIRY, null),
        stale: sessionStruct('stale', NOW_SECONDS + SESSION_EXPIRY, 'session-gone'),
      },
    })

    await transport.resume()

    expect(listSessions).toHaveBeenCalled()
    expect(walletKit.callsTo('disconnectSession')).toEqual([
      { reason: getSdkError('USER_DISCONNECTED'), topic: 'legacy' },
      { reason: getSdkError('USER_DISCONNECTED'), topic: 'stale' },
    ])
    expect(callsOf('wallet_revokeSession').map(([dappRequest]) => dappRequest.params)).toEqual([
      { sessionId: SESSION_ID },
    ])
  })

  test('extends a session once less than the SDK lifetime minus a day is left', async () => {
    const threshold = SESSION_EXPIRY - ONE_DAY
    const fresh = setup({
      sessions: { 'topic-1': sessionStruct('topic-1', NOW_SECONDS + threshold) },
    })
    const aging = setup({
      sessions: { 'topic-1': sessionStruct('topic-1', NOW_SECONDS + threshold - 1) },
    })

    await fresh.transport.resume()
    await aging.transport.resume()

    expect(fresh.walletKit.callsTo('extendSession')).toEqual([])
    expect(aging.walletKit.callsTo('extendSession')).toEqual([{ topic: 'topic-1' }])
  })

  test('does not reconcile while locked', async () => {
    const { listSessions, transport } = setup({ unlocked: false })

    await transport.resume()

    expect(listSessions).not.toHaveBeenCalled()
  })

  test('handles restored proposals as unverified and still refuses flagged ones', async () => {
    const { callsOf, transport, walletKit } = setup()

    walletKit.failOnce('rejectSession', new Error('offline'))
    walletKit.propose(proposal(1), verifyContext(true))
    await flush()
    walletKit.proposals.set(2, proposal(2))
    await transport.resume()
    await flush()

    expect(walletKit.callsTo('rejectSession')).toMatchObject([{ id: 1 }, { id: 1 }])
    const [[, context]] = callsOf('wallet_createSession') as [[DappRequest, DappRequestContext]]

    expect(context.requester?.verified).toEqual({ origin: '', validation: 'UNKNOWN' })
    expect(callsOf('wallet_createSession')).toHaveLength(1)
  })
})
