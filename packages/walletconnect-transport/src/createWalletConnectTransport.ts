import type { IWalletKit, WalletKitTypes } from '@reown/walletkit'
import type { Logger } from '@repo/logger'
import type {
  DappAuthorization,
  DappSessionNotice,
  DappTransportSessionRef,
  PendingDappSession,
} from '@repo/wallet-core'
import type { PendingRequestTypes, ProposalTypes, Verify } from '@walletconnect/types'
import { isConformingNamespaces } from '@walletconnect/utils'

import { isFlaggedScam, requesterOf } from './requester'
import {
  errorResponse,
  FLAGGED_PROPOSAL_REASON,
  flaggedRequestResponse,
  isJsonRpcError,
  type JsonRpcResponse,
  proposalRejectionReason,
  resultResponse,
  SETTLEMENT_FAILED_REASON,
  UNSUPPORTED_CHAINS_REASON,
  USER_DISCONNECTED_REASON,
} from './responses'
import { toCreateSessionParams, toSessionNamespaces } from './sessionNamespaces'

export const WALLETCONNECT_TRANSPORT = 'walletconnect'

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
  | 'getPendingSessionRequests'
>

export type WalletConnectTransport = {
  /** Subscribes to WalletKit events and core notices. Idempotent. */
  start: () => void
  /** Unsubscribes everything. */
  stop: () => void
  /** Pairs with a `wc:` URI; rejects with the SDK's error unchanged. */
  pair: (uri: string) => Promise<void>
  /**
   * After unlock and on return to foreground: reconciles WalletKit and core sessions, extends live
   * ones, handles pending proposals and requests the SDK did not re-emit. Never rejects (logs).
   */
  resume: () => Promise<void>
}

export type CreateWalletConnectTransportInput = {
  walletKit: WalletKitPort
  dapps: DappAuthorization
  isUnlocked: () => boolean
  logger: Logger
  clock: { now(): number }
}

/** WalletConnect sessions last 7 days; a live one is extended once less than this is left. */
const EXTEND_WITHIN_MS = 6 * 24 * 60 * 60 * 1000

type ProposalInput = {
  id: number
  proposal: ProposalTypes.Struct
  /** Absent for a proposal read back from the SDK store, which keeps no Verify context. */
  verifyContext: Verify.Context | undefined
}

const noop = (): void => {}

/**
 * Connects WalletKit to the core's dApp authorization: proposals become `createSession`, requests
 * `invokeMethod`, and the core's notices reach the dApp as session events, updates and disconnects.
 * Every proposal and request is answered; failures past that point are logged, never thrown.
 */
export function createWalletConnectTransport({
  clock,
  dapps,
  isUnlocked,
  logger,
  walletKit,
}: CreateWalletConnectTransportInput): WalletConnectTransport {
  const log = logger.child({ module: 'walletconnect' })
  const proposalsInFlight = new Set<number>()
  /** Flagged proposals whose rejection has not gone through; they never reach the user. */
  const flaggedProposals = new Set<number>()
  const requestsInFlight = new Set<number>()
  /**
   * Answers computed but not delivered yet. A request that comes back after a failed respond gets
   * the stored answer again instead of running its method twice.
   */
  const unsentAnswers = new Map<number, JsonRpcResponse>()
  const noticeQueues = new Map<string, Promise<void>>()
  let unsubscribeNotices: (() => void) | null = null

  // Between `approveSession` and `commit` a WalletConnect session exists that the core does not
  // know yet. Approvals and the reconcile snapshot run one at a time so `resume` never mistakes it
  // for an orphan, and requests wait for running approvals so the dApp's first call finds its session.
  let exclusiveTail: Promise<void> = Promise.resolve()
  const exclusive = <T>(task: () => Promise<T>): Promise<T> => {
    const run = exclusiveTail.then(task)

    exclusiveTail = run.then(noop, noop)

    return run
  }

  const refOf = (topic: string): DappTransportSessionRef => ({
    id: topic,
    transport: WALLETCONNECT_TRANSPORT,
  })

  const disconnect = async (topic: string): Promise<void> => {
    try {
      await walletKit.disconnectSession({ reason: USER_DISCONNECTED_REASON, topic })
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

  const revoke = async (topic: string): Promise<void> => {
    try {
      await dapps.revokeSession({ session: refOf(topic) })
    } catch (error) {
      log.warn('Could not revoke a dApp session', { error, topic })
    }
  }

  /**
   * Approves on WalletConnect, then stores the session under its topic; never rejects. The grant's
   * method policy is not sent as `scopedProperties`: the SDK accepts them only under bare namespace
   * keys and cannot update them later, and the core enforces the policy itself.
   */
  const settle = (proposal: ProposalTypes.Struct, pending: PendingDappSession): Promise<void> =>
    exclusive(async () => {
      const { id } = proposal
      const namespaces = toSessionNamespaces(pending.sessionScopes)
      // The core refuses unsupported required scopes before asking; this catches what is left,
      // e.g. a required chain the user granted no account on.
      const nonConforming = isConformingNamespaces(
        proposal.requiredNamespaces ?? {},
        namespaces,
        'approve()',
      )

      if (nonConforming) {
        log.warn('The approved session does not cover the required namespaces', {
          proposalId: id,
          reason: nonConforming.message,
        })

        try {
          await walletKit.rejectSession({ id, reason: UNSUPPORTED_CHAINS_REASON })
        } catch (error) {
          log.warn('Could not reject a session proposal', { error, proposalId: id })
        }

        return
      }

      let topic: string

      try {
        const session = await walletKit.approveSession({ id, namespaces })

        topic = session.topic
      } catch (error) {
        log.warn('Could not approve a session proposal', { error, proposalId: id })

        try {
          await walletKit.rejectSession({ id, reason: SETTLEMENT_FAILED_REASON })
        } catch (rejectError) {
          // The proposal is usually gone already (expired, or settled before the failure).
          log.debug('Could not reject the proposal after a failed approval', {
            error: rejectError,
            proposalId: id,
          })
        }

        return
      }

      try {
        await pending.commit(topic)
      } catch (error) {
        log.error('Could not store an approved WalletConnect session', error, { topic })
        await disconnect(topic)
      }
    })

  const handleProposal = async ({ id, proposal, verifyContext }: ProposalInput): Promise<void> => {
    if (proposalsInFlight.has(id)) return
    proposalsInFlight.add(id)

    try {
      if (flaggedProposals.has(id) || isFlaggedScam(verifyContext)) {
        flaggedProposals.add(id)
        log.warn('Refused a session proposal from a flagged site', { proposalId: id })
        await walletKit.rejectSession({ id, reason: FLAGGED_PROPOSAL_REASON })
        flaggedProposals.delete(id)

        return
      }

      let pending: PendingDappSession

      try {
        pending = await dapps.createSession({
          params: toCreateSessionParams(proposal),
          requester: requesterOf(verifyContext, proposal.proposer.metadata),
          transport: WALLETCONNECT_TRANSPORT,
        })
      } catch (error) {
        if (!isJsonRpcError(error)) {
          log.error('A session proposal failed', error, { proposalId: id })
        }

        await walletKit.rejectSession({ id, reason: proposalRejectionReason(error) })

        return
      }

      await settle(proposal, pending)
    } catch (error) {
      log.warn('Could not answer a session proposal', { error, proposalId: id })
    } finally {
      proposalsInFlight.delete(id)
    }
  }

  const answerRequest = async ({
    id,
    params,
    topic,
    verifyContext,
  }: PendingRequestTypes.Struct): Promise<JsonRpcResponse> => {
    if (isFlaggedScam(verifyContext)) {
      log.warn('Refused a session request from a flagged site', { requestId: id, topic })

      return flaggedRequestResponse(id)
    }

    await exclusiveTail

    try {
      const result = await dapps.invokeMethod({
        chainId: params.chainId,
        request: { method: params.request.method, params: params.request.params },
        requester: requesterOf(verifyContext, walletKit.getActiveSessions()[topic]?.peer.metadata),
        session: refOf(topic),
      })

      return resultResponse(id, result)
    } catch (error) {
      if (!isJsonRpcError(error)) {
        log.error('A session request failed', error, {
          method: params.request.method,
          requestId: id,
          topic,
        })
      }

      return errorResponse(id, error)
    }
  }

  const handleRequest = async (request: PendingRequestTypes.Struct): Promise<void> => {
    const { id, topic } = request

    if (requestsInFlight.has(id)) return
    requestsInFlight.add(id)

    try {
      let response = unsentAnswers.get(id)

      if (!response) {
        response = await answerRequest(request)
        unsentAnswers.set(id, response)
      }

      await walletKit.respondSessionRequest({ response, topic })
      unsentAnswers.delete(id)
    } catch (error) {
      // Offline, or the session or request is gone. The answer stays stored: if the request comes
      // back, only the respond is retried.
      log.warn('Could not answer a session request', { error, requestId: id, topic })
    } finally {
      requestsInFlight.delete(id)
    }
  }

  const deliverNotice = async (notice: DappSessionNotice): Promise<void> => {
    const topic = notice.session.id

    try {
      switch (notice.type) {
        case 'event':
          await walletKit.emitSessionEvent({
            chainId: notice.chainId,
            event: { data: notice.data, name: notice.name },
            topic,
          })
          break
        case 'scopesChanged': {
          const grant = await dapps.getSession({ session: notice.session })

          if (grant) {
            await walletKit.updateSession({
              namespaces: toSessionNamespaces(grant.sessionScopes),
              topic,
            })
          } else {
            await disconnect(topic)
          }
          break
        }
        case 'ended':
          await disconnect(topic)
          break
      }
    } catch (error) {
      log.warn('Could not tell a dApp about a session change', {
        error,
        notice: notice.type,
        topic,
      })
    }
  }

  /** Notices of one session reach the dApp in order; sessions do not wait for each other. */
  const onNotice = (notice: DappSessionNotice): void => {
    if (notice.session.transport !== WALLETCONNECT_TRANSPORT) return

    const topic = notice.session.id
    const next = (noticeQueues.get(topic) ?? Promise.resolve()).then(() => deliverNotice(notice))

    noticeQueues.set(topic, next)
    void next.then(() => {
      if (noticeQueues.get(topic) === next) noticeQueues.delete(topic)
    })
  }

  const onSessionProposal = ({ id, params, verifyContext }: WalletKitTypes.SessionProposal) => {
    void handleProposal({ id, proposal: params, verifyContext })
  }
  const onSessionRequest = (request: WalletKitTypes.SessionRequest) => {
    void handleRequest(request)
  }
  const onSessionDelete = ({ topic }: WalletKitTypes.SessionDelete) => {
    // May wait for unlock; runs on its own so other events keep flowing.
    void revoke(topic)
  }
  const onRequestExpire = ({ id }: WalletKitTypes.SessionRequestExpire) => {
    unsentAnswers.delete(id)
  }

  const reconcile = async (): Promise<void> => {
    const { active, live } = await exclusive(async () => {
      const active = walletKit.getActiveSessions()
      const listed = await dapps.listSessions({ transport: WALLETCONNECT_TRANSPORT })

      return { active, live: new Set(listed.map(({ session }) => session.id)) }
    })
    const now = clock.now()
    const tasks: Promise<void>[] = []

    for (const session of Object.values(active)) {
      if (!live.has(session.topic)) {
        tasks.push(disconnect(session.topic))
      } else if (session.expiry * 1000 - now < EXTEND_WITHIN_MS) {
        tasks.push(extend(session.topic))
      }
    }

    for (const topic of live) {
      if (!Object.hasOwn(active, topic)) tasks.push(revoke(topic))
    }

    await Promise.all(tasks)
  }

  /** Proposals and requests the SDK holds but did not (re-)emit, e.g. after a suspend. */
  const handlePending = (unlocked: boolean): void => {
    const nowSeconds = clock.now() / 1000

    if (unlocked) {
      // An array at runtime, though typed as a record keyed by id.
      const proposals = Object.values(walletKit.getPendingSessionProposals())
      const pendingIds = new Set(proposals.map(({ id }) => id))

      // A flagged proposal the SDK dropped (expired) needs no rejection any more.
      for (const id of flaggedProposals) if (!pendingIds.has(id)) flaggedProposals.delete(id)

      for (const proposal of proposals) {
        if (proposal.expiryTimestamp <= nowSeconds) continue
        void handleProposal({ id: proposal.id, proposal, verifyContext: undefined })
      }
    }

    const requests = walletKit.getPendingSessionRequests()
    const pendingIds = new Set(requests.map(({ id }) => id))

    // An answer whose request the SDK dropped (expired) can never be delivered.
    for (const id of unsentAnswers.keys()) {
      if (!pendingIds.has(id) && !requestsInFlight.has(id)) unsentAnswers.delete(id)
    }

    // Also while locked: the core answers or waits for unlock as each method requires.
    for (const request of requests) {
      const expiry = request.params.request.expiryTimestamp

      if (expiry !== undefined && expiry <= nowSeconds) continue
      void handleRequest(request)
    }
  }

  return {
    async pair(uri) {
      await walletKit.pair({ uri })
    },

    async resume() {
      const unlocked = isUnlocked()

      if (unlocked) {
        try {
          await reconcile()
        } catch (error) {
          log.warn('Could not reconcile WalletConnect sessions', { error })
        }
      }

      try {
        handlePending(unlocked)
      } catch (error) {
        log.warn('Could not read pending WalletConnect proposals and requests', { error })
      }
    },

    start() {
      if (unsubscribeNotices) return

      walletKit.on('session_proposal', onSessionProposal)
      walletKit.on('session_request', onSessionRequest)
      walletKit.on('session_delete', onSessionDelete)
      walletKit.on('session_request_expire', onRequestExpire)
      unsubscribeNotices = dapps.subscribe(onNotice)
    },

    stop() {
      if (!unsubscribeNotices) return

      walletKit.off('session_proposal', onSessionProposal)
      walletKit.off('session_request', onSessionRequest)
      walletKit.off('session_delete', onSessionDelete)
      walletKit.off('session_request_expire', onRequestExpire)
      unsubscribeNotices()
      unsubscribeNotices = null
    },
  }
}
