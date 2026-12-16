import type { IWalletKit, WalletKitTypes } from '@reown/walletkit'
import type { Logger } from '@repo/logger'
import {
  type DappNotification,
  type DappProvider,
  type DappRequester,
  WALLET_RPC_ERROR_CODES,
  WalletRpcError,
} from '@repo/wallet-core'
import { CAIP_METHODS, CAIP_NOTIFICATIONS, type Caip25CreateSessionResult } from '@repo/wallet-rpc'
import {
  formatJsonRpcError,
  formatJsonRpcResult,
  getError,
  INTERNAL_ERROR,
  type ErrorResponse,
  type JsonRpcResponse,
} from '@walletconnect/jsonrpc-utils'
import { SESSION_EXPIRY } from '@walletconnect/sign-client'
import { ONE_DAY, toMiliseconds } from '@walletconnect/time'
import type { PendingRequestTypes, ProposalTypes, SessionTypes } from '@walletconnect/types'
import { getSdkError, parseNamespaceKey, type SdkErrorKey } from '@walletconnect/utils'

import { toCreateSessionParams, toSessionNamespaces } from './sessionNamespaces'

/** The part of WalletKit the transport drives. */
export type WalletKitPort = Pick<
  IWalletKit,
  | 'on'
  | 'off'
  | 'pair'
  | 'approveSession'
  | 'rejectSession'
  | 'respondSessionRequest'
  | 'emitSessionEvent'
  | 'updateSession'
  | 'extendSession'
  | 'disconnectSession'
  | 'getActiveSessions'
  | 'getPendingSessionProposals'
>

export type WalletConnectTransport = {
  /** Subscribes to WalletKit events and provider notifications. Idempotent. */
  start: () => void
  /** Unsubscribes everything. */
  stop: () => void
  /** Pairs with a `wc:` URI; rejects with the SDK's error unchanged. */
  pair: (uri: string) => Promise<void>
  /**
   * After unlock and on return to the foreground: reconciles WalletKit and provider sessions,
   * extends live ones and handles pending proposals, which the SDK does not re-emit. Never rejects
   * (logs).
   */
  resume: () => Promise<void>
}

export type CreateWalletConnectTransportInput = {
  walletKit: WalletKitPort
  dapps: DappProvider
  /** The CAIP-2 namespaces the wallet serves; a proposal requiring another one is refused. */
  namespaces: readonly string[]
  isUnlocked: () => boolean
  logger: Logger
  clock: { now(): number }
}

/**
 * The CAIP-171 session id travels in the WalletConnect session's `sessionProperties`, so the
 * topic → session mapping survives restarts with the SDK's own store.
 */
const SESSION_ID_PROPERTY = 'sessionId'

/** A WalletConnect session is extended once less than this is left of its lifetime (ms). */
const EXTEND_WITHIN_MS = toMiliseconds(SESSION_EXPIRY - ONE_DAY)

/** Why a proposal is refused, by the provider's error code; anything else is a plain refusal. */
const PROPOSAL_REJECTION_REASONS: Partial<Record<number, SdkErrorKey>> = {
  [WALLET_RPC_ERROR_CODES.UNSUPPORTED_CHAINS]: 'UNSUPPORTED_CHAINS',
  [WALLET_RPC_ERROR_CODES.UNSUPPORTED_METHODS]: 'UNSUPPORTED_METHODS',
  [WALLET_RPC_ERROR_CODES.UNSUPPORTED_NOTIFICATIONS]: 'UNSUPPORTED_EVENTS',
}

const noop = (): void => {}

function proposalRejectionReason(error: unknown): ErrorResponse {
  const key = error instanceof WalletRpcError ? PROPOSAL_REJECTION_REASONS[error.code] : undefined

  return getSdkError(key ?? 'USER_REJECTED')
}

function sessionIdOf(session: SessionTypes.Struct): string | undefined {
  return session.sessionProperties?.[SESSION_ID_PROPERTY]
}

/**
 * Maps WalletKit to the wallet's CAIP Multichain API: proposals become `wallet_createSession`,
 * requests `wallet_invokeMethod`, deletions `wallet_revokeSession`, and `wallet_notify` /
 * `wallet_sessionChanged` become session events, updates and disconnects. Every proposal and
 * request is answered; failures past that point are logged, never thrown.
 */
export function createWalletConnectTransport({
  clock,
  dapps,
  isUnlocked,
  logger,
  namespaces,
  walletKit,
}: CreateWalletConnectTransportInput): WalletConnectTransport {
  const log = logger.child({ module: 'walletconnect' })
  /** Running proposals and requests by id; aborted when the SDK reports them expired. */
  const proposalsInFlight = new Map<number, AbortController>()
  const requestsInFlight = new Map<number, AbortController>()
  /** Flagged proposals whose rejection has not gone through; they never reach the provider. */
  const flaggedProposals = new Set<number>()
  /**
   * Answers computed but not delivered. When the SDK emits the request again only the respond is
   * retried; the method never runs twice.
   */
  const unsentAnswers = new Map<number, JsonRpcResponse>()
  /** topic → session, kept for `session_delete`, which the SDK emits after dropping the session. */
  const sessions = new Map<string, string>()
  /** Sessions the provider created whose WalletConnect approval is still running. */
  const settling = new Set<string>()
  const notificationQueues = new Map<string, Promise<void>>()
  let unsubscribe: (() => void) | null = null

  // Approvals and the reconcile snapshot run one at a time, so a reconcile never sees a
  // WalletConnect session whose provider session it did not list.
  let exclusiveTail: Promise<void> = Promise.resolve()
  const exclusive = <T>(task: () => Promise<T>): Promise<T> => {
    const run = exclusiveTail.then(task)

    exclusiveTail = run.then(noop, noop)

    return run
  }

  const remember = (session: SessionTypes.Struct): string | undefined => {
    const sessionId = sessionIdOf(session)

    if (sessionId) sessions.set(session.topic, sessionId)

    return sessionId
  }

  const rebuildSessions = (): SessionTypes.Struct[] => {
    const active = Object.values(walletKit.getActiveSessions())

    sessions.clear()
    for (const session of active) remember(session)

    return active
  }

  const topicOf = (sessionId: string): string | undefined => {
    for (const [topic, id] of sessions) if (id === sessionId) return topic

    return undefined
  }

  const disconnect = async (topic: string): Promise<void> => {
    sessions.delete(topic)

    try {
      await walletKit.disconnectSession({ reason: getSdkError('USER_DISCONNECTED'), topic })
    } catch (error) {
      log.warn('Could not disconnect a WalletConnect session', { error, topic })
    }
  }

  const extend = async (topic: string): Promise<void> => {
    try {
      await walletKit.extendSession({ topic })
    } catch (error) {
      log.warn('Could not extend a WalletConnect session', { error, topic })
    }
  }

  /** The provider uses the requester stored on the session. */
  const revoke = async (sessionId: string): Promise<void> => {
    try {
      await dapps.request({ method: CAIP_METHODS.revokeSession, params: { sessionId } })
    } catch (error) {
      log.warn('Could not revoke a dApp session', { error, sessionId })
    }
  }

  /** Approves on WalletConnect with the provider's scopes; revokes the session if that fails. */
  const settle = (id: number, created: Caip25CreateSessionResult): Promise<void> => {
    const { sessionId } = created

    settling.add(sessionId)

    return exclusive(async () => {
      try {
        const session = await walletKit.approveSession({
          id,
          namespaces: toSessionNamespaces(created.scopes),
          sessionProperties: { [SESSION_ID_PROPERTY]: sessionId },
        })

        remember(session)
      } catch (error) {
        log.warn('Could not approve a session proposal', { error, proposalId: id })
        await revoke(sessionId)

        try {
          await walletKit.rejectSession({ id, reason: getSdkError('SESSION_SETTLEMENT_FAILED') })
        } catch (rejectError) {
          // Usually gone already (expired, or settled before the failure).
          log.debug('Could not reject the proposal after a failed approval', {
            error: rejectError,
            proposalId: id,
          })
        }
      } finally {
        settling.delete(sessionId)
      }
    })
  }

  const handleProposal = async (
    proposal: ProposalTypes.Struct,
    verified: DappRequester['verified'],
  ): Promise<void> => {
    const { id } = proposal

    if (proposalsInFlight.has(id)) return

    const controller = new AbortController()

    proposalsInFlight.set(id, controller)

    try {
      if (flaggedProposals.has(id) || verified.isScam === true) {
        // CAIP-25: a refusal tells the dApp nothing more.
        flaggedProposals.add(id)
        log.warn('Refused a session proposal from a flagged site', { proposalId: id })
        await walletKit.rejectSession({ id, reason: getSdkError('USER_REJECTED') })
        flaggedProposals.delete(id)

        return
      }

      const requiresUnserved = Object.keys(proposal.requiredNamespaces ?? {}).some(
        key => !namespaces.includes(parseNamespaceKey(key)),
      )

      if (requiresUnserved) {
        // The SDK would refuse the approval after the user approved; refuse before asking.
        await walletKit.rejectSession({ id, reason: getSdkError('UNSUPPORTED_NAMESPACE_KEY') })

        return
      }

      const requester: DappRequester = { metadata: proposal.proposer.metadata, verified }
      let created: Caip25CreateSessionResult

      try {
        created = await dapps.request(
          { method: CAIP_METHODS.createSession, params: toCreateSessionParams(proposal) },
          { requester, signal: controller.signal },
        )
      } catch (error) {
        if (!(error instanceof WalletRpcError)) {
          log.error('A session proposal failed', error, { proposalId: id })
        }

        if (!controller.signal.aborted) {
          await walletKit.rejectSession({ id, reason: proposalRejectionReason(error) })
        }

        return
      }

      if (controller.signal.aborted) {
        // The proposal expired while the user approved: nothing left to settle.
        await revoke(created.sessionId)

        return
      }

      await settle(id, created)
    } catch (error) {
      log.warn('Could not answer a session proposal', { error, proposalId: id })
    } finally {
      proposalsInFlight.delete(id)
    }
  }

  const answerRequest = async (
    { id, params, topic, verifyContext }: PendingRequestTypes.Struct,
    signal: AbortSignal,
  ): Promise<JsonRpcResponse> => {
    if (verifyContext.verified.isScam === true) {
      log.warn('Refused a session request from a flagged site', { requestId: id, topic })

      return formatJsonRpcError(id, getSdkError('USER_REJECTED'))
    }

    const session = walletKit.getActiveSessions()[topic]
    const sessionId = session && remember(session)

    if (!session || !sessionId) {
      // A WalletConnect session the provider never created: it is ended like on reconcile.
      log.warn('A session request came on a session without a session id', { requestId: id, topic })
      await disconnect(topic)

      return formatJsonRpcError(id, getSdkError('USER_DISCONNECTED'))
    }

    try {
      const envelope = await dapps.request(
        {
          method: CAIP_METHODS.invokeMethod,
          params: { chainId: params.chainId, request: params.request, sessionId },
        },
        {
          requester: { metadata: session.peer.metadata, verified: verifyContext.verified },
          signal,
        },
      )

      return 'result' in envelope
        ? formatJsonRpcResult(id, envelope.result.result ?? null)
        : // The SDK types `data` as a string but serializes any JSON value.
          formatJsonRpcError(id, envelope.error as ErrorResponse)
    } catch (error) {
      if (error instanceof WalletRpcError) {
        return formatJsonRpcError(id, {
          code: error.code,
          message: error.message,
          // The SDK types `data` as a string but serializes any JSON value.
          ...(error.data === undefined ? {} : { data: error.data as unknown as string }),
        })
      }

      log.error('A session request failed', error, {
        method: params.request.method,
        requestId: id,
        topic,
      })

      return formatJsonRpcError(id, getError(INTERNAL_ERROR))
    }
  }

  const handleRequest = async (request: PendingRequestTypes.Struct): Promise<void> => {
    const { id, topic } = request

    if (requestsInFlight.has(id)) return

    const controller = new AbortController()

    requestsInFlight.set(id, controller)

    try {
      let response = unsentAnswers.get(id)

      if (!response) {
        response = await answerRequest(request, controller.signal)
        if (controller.signal.aborted) return
        unsentAnswers.set(id, response)
      }

      await walletKit.respondSessionRequest({ response, topic })
      unsentAnswers.delete(id)
    } catch (error) {
      // Offline, or the session is gone; the answer stays stored for the SDK's next emission.
      log.warn('Could not answer a session request', { error, requestId: id, topic })
    } finally {
      requestsInFlight.delete(id)
    }
  }

  const deliverNotification = async (
    topic: string,
    notification: DappNotification,
  ): Promise<void> => {
    try {
      if (notification.method === CAIP_NOTIFICATIONS.notify) {
        const { notification: event, scope } = notification.params

        await walletKit.emitSessionEvent({
          chainId: scope,
          event: { data: event.params, name: event.method },
          topic,
        })
      } else if (Object.keys(notification.params.sessionScopes).length > 0) {
        await walletKit.updateSession({
          namespaces: toSessionNamespaces(notification.params.sessionScopes),
          topic,
        })
      } else {
        // CAIP-316: empty scopes are the wallet ending the session.
        await disconnect(topic)
      }
    } catch (error) {
      log.warn('Could not tell a dApp about a session change', {
        error,
        notification: notification.method,
        topic,
      })
    }
  }

  /** Notifications of one session reach the dApp in order; sessions do not wait for each other. */
  const onNotification = (notification: DappNotification): void => {
    const { sessionId } = notification.params
    const topic = sessionId === undefined ? undefined : topicOf(sessionId)

    if (!topic) return

    const next = (notificationQueues.get(topic) ?? Promise.resolve()).then(() =>
      deliverNotification(topic, notification),
    )

    notificationQueues.set(topic, next)
    void next.then(() => {
      if (notificationQueues.get(topic) === next) notificationQueues.delete(topic)
    })
  }

  const onSessionProposal = ({ params, verifyContext }: WalletKitTypes.SessionProposal) => {
    void handleProposal(params, verifyContext.verified)
  }
  const onSessionRequest = (request: WalletKitTypes.SessionRequest) => {
    void handleRequest(request)
  }
  const onSessionDelete = ({ topic }: WalletKitTypes.SessionDelete) => {
    const sessionId = sessions.get(topic)

    sessions.delete(topic)
    if (sessionId) void revoke(sessionId)
  }
  const onProposalExpire = ({ id }: WalletKitTypes.ProposalExpire) => {
    proposalsInFlight.get(id)?.abort()
    flaggedProposals.delete(id)
  }
  const onRequestExpire = ({ id }: WalletKitTypes.SessionRequestExpire) => {
    requestsInFlight.get(id)?.abort()
    unsentAnswers.delete(id)
  }

  const reconcile = async (): Promise<void> => {
    const { active, live } = await exclusive(async () => {
      const listed = await dapps.listSessions()

      return { active: rebuildSessions(), live: new Set(listed.map(({ sessionId }) => sessionId)) }
    })
    const now = clock.now()
    const tasks: Promise<void>[] = []
    const covered = new Set<string>()

    for (const session of active) {
      const sessionId = sessionIdOf(session)

      if (!sessionId || !live.has(sessionId)) {
        tasks.push(disconnect(session.topic))
      } else {
        covered.add(sessionId)
        if (toMiliseconds(session.expiry) - now < EXTEND_WITHIN_MS)
          tasks.push(extend(session.topic))
      }
    }

    for (const sessionId of live) {
      if (covered.has(sessionId) || settling.has(sessionId)) continue
      tasks.push(revoke(sessionId))
    }

    await Promise.all(tasks)
  }

  /** Proposals the SDK holds but does not re-emit, e.g. after a restart. */
  const handlePendingProposals = (): void => {
    // An array at runtime, though typed as a record keyed by id.
    for (const proposal of Object.values(walletKit.getPendingSessionProposals())) {
      // The SDK keeps no Verify context for them; like sign-client's `getVerifyContext` when
      // nothing was verified, the requester is UNKNOWN with no origin.
      void handleProposal(proposal, { origin: '', validation: 'UNKNOWN' })
    }
  }

  return {
    async pair(uri) {
      await walletKit.pair({ uri })
    },

    async resume() {
      if (isUnlocked()) {
        try {
          await reconcile()
        } catch (error) {
          log.warn('Could not reconcile WalletConnect sessions', { error })
        }
      }

      try {
        handlePendingProposals()
      } catch (error) {
        log.warn('Could not read pending WalletConnect proposals', { error })
      }
    },

    start() {
      if (unsubscribe) return

      rebuildSessions()
      walletKit.on('session_proposal', onSessionProposal)
      walletKit.on('session_request', onSessionRequest)
      walletKit.on('session_delete', onSessionDelete)
      walletKit.on('proposal_expire', onProposalExpire)
      walletKit.on('session_request_expire', onRequestExpire)
      unsubscribe = dapps.subscribe(onNotification)
    },

    stop() {
      if (!unsubscribe) return

      walletKit.off('session_proposal', onSessionProposal)
      walletKit.off('session_request', onSessionRequest)
      walletKit.off('session_delete', onSessionDelete)
      walletKit.off('proposal_expire', onProposalExpire)
      walletKit.off('session_request_expire', onRequestExpire)
      unsubscribe()
      unsubscribe = null
    },
  }
}
