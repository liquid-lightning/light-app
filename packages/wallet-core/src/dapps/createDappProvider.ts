import {
  CAIP_METHODS,
  type Caip25CreateSessionResult,
  type Caip27InvokeMethodResult,
  type Caip285RevokeSessionResult,
  type Caip312GetSessionResult,
  parseCaip2ChainId,
} from '@repo/wallet-rpc'

import type { AccountRegistry } from '../accounts/account-registry/AccountRegistry'
import type { AccountGroupRecord } from '../accounts/account-registry/model/account-group'
import type { AccountModelState } from '../accounts/account-registry/model/account-model'
import type {
  DappSessionChainScope,
  DappSessionRecord,
} from '../accounts/account-registry/model/dapp-session'
import type { AccountGroupId, DappSessionId } from '../accounts/account-registry/model/identifiers'
import type { ConfirmationQueue } from '../confirmations/createConfirmationQueue'
import type { Clock } from '../ports'
import { isRecord } from '../shared/guards'
import {
  WALLET_RPC_ERROR_CODES,
  WalletRpcError,
  WalletRpcUnsupportedMethodError,
} from '../wallet-rpc/errors'
import {
  buildDappConnectAccounts,
  listConnectableAccountGroups,
  trySelectedAccountGroupId,
} from './connectableAccounts'
import {
  DAPP_CONNECT_CONFIRMATION_KIND,
  type DappConnectChain,
  type DappConnectConfirmationData,
  type DappConnectResult,
} from './connectConfirmation'
import type { DappProvider, DappRequestContext, DappRequester } from './contract'
import type { DappChains } from './dappChains'
import type { DappSessionStore } from './dappSessionStore'
import { CAIP27_UNAUTHORIZED_MESSAGE, dappErrors } from './errors'

const DAY_MS = 24 * 60 * 60 * 1000

/** How long a dapp stays connected after its last request (owner decision: 30 days). */
export const DAPP_SESSION_TTL_MS = 30 * DAY_MS

/** A used session's lifetime is written back at most this often. */
const DAPP_SESSION_REFRESH_MS = DAY_MS

export type DappProviderDependencies = {
  chains: DappChains
  clock: Clock
  confirm: ConfirmationQueue['confirm']
  registry: AccountRegistry
  sessions: DappSessionStore
  waitForUnlock: ConfirmationQueue['waitForUnlock']
}

/** What the dapp asked for on one chain, from every scope object naming it. */
type RequestedChain = { methods: Set<string> }

/** A requested chain the wallet serves, with what of the request its family serves. */
type OfferedChain = DappConnectChain & { notifications: string[] }

/** The wallet as a CAIP Multichain API provider over its stored CAIP-25 sessions. */
export function createDappProvider({
  chains,
  clock,
  confirm,
  registry,
  sessions,
  waitForUnlock,
}: DappProviderDependencies): DappProvider {
  /**
   * The stored session `sessionId` names, once unlocked; code 0 when there is none. While locked,
   * a wait that needs the person is listed under the session's requester, or the transport's when
   * the locked core does not know the session yet (after a cold start).
   */
  const unlockedSession = async (
    sessionId: string | undefined,
    { requester, signal }: DappRequestContext,
    { listed }: { listed: boolean },
  ): Promise<DappSessionRecord> => {
    if (sessionId === undefined) throw dappErrors.unknownSession()

    await waitForUnlock(
      listed ? (sessions.indexed(sessionId)?.requester ?? requester ?? null) : null,
      signal,
    )

    const session = (await sessions.read()).dappSessions[sessionId as DappSessionId]

    if (!session) throw dappErrors.unknownSession()

    return session
  }

  /**
   * CAIP-25: what each requested chain's owner serves of it; impossible requests never ask. Each
   * granted chain carries every notification its group declares, whatever the dapp listed: a
   * wallet MAY authorize additional scope properties (as Jetty did).
   */
  const offer = async (requested: Map<string, RequestedChain>): Promise<OfferedChain[]> => {
    const offered: OfferedChain[] = []
    const unservedMethods = new Set<string>()
    let askedMethods = false

    for (const [chainId, wanted] of requested) {
      const served = await chains.resolve(chainId)

      if (!served) continue

      const methods = [...wanted.methods].filter(method => served.methods.includes(method))

      askedMethods ||= wanted.methods.size > 0
      for (const method of wanted.methods) {
        if (!methods.includes(method)) unservedMethods.add(method)
      }

      offered.push({
        family: served.chain.family,
        chainId,
        methods: methods.map(id => ({ id, read: served.readMethods.includes(id) })),
        name: served.name,
        notifications: [...served.notifications],
      })
    }

    if (offered.length === 0) throw dappErrors.unsupportedChains([...requested.keys()])

    if (askedMethods && offered.every(chain => chain.methods.length === 0)) {
      throw dappErrors.unsupportedMethods([...unservedMethods])
    }

    return offered
  }

  /** A used session lives on; the vault is written at most once a day per session. */
  const refreshLifetime = async (session: DappSessionRecord): Promise<void> => {
    const expiresAt = clock.now() + DAPP_SESSION_TTL_MS

    if (expiresAt - session.expiresAt < DAPP_SESSION_REFRESH_MS) return

    await sessions.update(
      model =>
        registry.extendDappSession({ accountModel: model, expiresAt, sessionId: session.id }),
      { quiet: session.id },
    )
  }

  const createSession = async (
    params: unknown,
    { requester: given, signal }: DappRequestContext,
  ): Promise<Caip25CreateSessionResult> => {
    if (!given) throw dappErrors.invalidParams(`${CAIP_METHODS.createSession} needs a requester.`)

    if (!isRecord(params)) throw dappErrors.invalidParams('params must be an object.')

    // Stored in the vault, whose read is strict: only the known fields, in their known types.
    const requester = toStoredRequester(given)

    const sessionId = optionalSessionId(params)
    const requested = requestedChains(params.scopes)

    await waitForUnlock(requester, signal)

    const existing =
      sessionId === undefined
        ? undefined
        : (await sessions.read()).dappSessions[sessionId as DappSessionId]

    if (sessionId !== undefined && !existing) throw dappErrors.unknownSession()

    const offered = await offer(requested)
    const accountModel = await sessions.read()
    const data: DappConnectConfirmationData = {
      accounts: buildDappConnectAccounts(accountModel, registry, [
        ...(existing?.accountGroupIds ?? []),
        ...connectedAccountGroupIds(accountModel, requester),
      ]),
      chains: offered.map(({ family, chainId, methods, name }) => ({
        family,
        chainId,
        methods,
        name,
      })),
      kind: DAPP_CONNECT_CONFIRMATION_KIND,
      requester,
    }
    const decision = await confirm<DappConnectResult>(
      { data, requester },
      undefined,
      requester,
      signal,
    )

    if (!decision.approved) throw dappErrors.userRejected('User rejected the connection request.')

    const approvedModel = await sessions.read()
    const selectedAccountGroupId = trySelectedAccountGroupId(registry, approvedModel)
    const accountGroupIds = grantedAccountGroupIds(
      listConnectableAccountGroups(approvedModel),
      selectedAccountGroupId,
      decision.result,
    )
    // The dapp's own from now on: selecting another account in the wallet does not move it.
    const defaultAccountGroupId =
      accountGroupIds.find(id => id === selectedAccountGroupId) ?? accountGroupIds[0]

    if (accountGroupIds.length === 0) {
      throw dappErrors.unauthorized('No account was approved for the session.')
    }

    const scopes: Record<string, DappSessionChainScope> = Object.fromEntries(
      offered.map(chain => [
        chain.chainId,
        {
          methods: Object.fromEntries(
            chain.methods.map(method => [
              method.id,
              method.read &&
                (decision.result?.preApproved[chain.chainId]?.includes(method.id) ?? false),
            ]),
          ),
          notifications: chain.notifications,
        },
      ]),
    )
    const expiresAt = clock.now() + DAPP_SESSION_TTL_MS
    let stored: DappSessionRecord | undefined

    if (existing) {
      // CAIP-25 / CAIP-316: the dapp updates its session; the answer tells it, no notification.
      await sessions.update(
        model => {
          if (!model.dappSessions[existing.id]) throw dappErrors.unknownSession()

          return registry.updateDappSession({
            accountModel: model,
            session: { accountGroupIds, expiresAt, scopes },
            sessionId: existing.id,
          })
        },
        { quiet: existing.id },
      )
      stored = { ...existing, accountGroupIds, expiresAt, scopes }
    } else {
      await sessions.update(model => {
        const granted = registry.grantDappSession({
          accountModel: model,
          session: { accountGroupIds, defaultAccountGroupId, expiresAt, requester, scopes },
        })

        stored = granted.dappSession

        return granted.accountModel
      })
    }

    if (!stored) throw dappErrors.unknownSession()

    return { scopes: await sessions.sessionScopes(stored), sessionId: stored.id }
  }

  const invokeMethod = async (
    params: unknown,
    context: DappRequestContext,
  ): Promise<Caip27InvokeMethodResult> => {
    if (
      !isRecord(params) ||
      typeof params.chainId !== 'string' ||
      !isRecord(params.request) ||
      typeof params.request.method !== 'string'
    ) {
      throw dappErrors.invalidParams('params must name a chainId and a request with its method.')
    }

    const sessionId = optionalSessionId(params)
    const { chainId } = params
    const { method } = params.request
    const request = { method, params: params.request.params }

    if (sessionId === undefined) throw dappErrors.unknownSession()

    if (sessions.locked()) {
      const family = sessions
        .indexed(sessionId)
        ?.chains.find(chain => chain.chainId === chainId)?.family
      const isRead =
        family !== undefined && (chains.group(family)?.readMethods.includes(method) ?? false)

      // A dapp may poll its reads; while the wallet is locked they fail rather than wait.
      if (isRead) throw dappErrors.locked()
    }

    const session = await unlockedSession(sessionId, context, { listed: true })
    const envelope = { chainId, sessionId }
    const scope = session.scopes[chainId]
    const served =
      scope && Object.hasOwn(scope.methods, method) ? await chains.resolve(chainId) : null

    if (!scope || !served?.methods.includes(method)) {
      return {
        ...envelope,
        error: { code: WALLET_RPC_ERROR_CODES.UNAUTHORIZED, message: CAIP27_UNAUTHORIZED_MESSAGE },
      }
    }

    await refreshLifetime(session)

    try {
      const result = await served.dispatch({
        accounts: session,
        context: {
          authorization: { isGranted: granted => scope.methods[granted] === true },
          confirm: (shown, complete) =>
            confirm(
              Promise.resolve(shown).then(confirmation => ({
                ...confirmation,
                chain: { id: chainId, name: served.name },
              })),
              complete,
              session.requester,
              context.signal,
            ),
          requester: session.requester,
        },
        request,
      })

      return { ...envelope, result: { method, result } }
    } catch (error) {
      // CAIP-27: the method's own errors travel inside the envelope.
      if (!(error instanceof WalletRpcError)) throw error

      return { ...envelope, error: { code: error.code, data: error.data, message: error.message } }
    }
  }

  const getSession = async (
    params: unknown,
    context: DappRequestContext,
  ): Promise<Caip312GetSessionResult> => {
    const session = await unlockedSession(
      isRecord(params) ? optionalSessionId(params) : undefined,
      context,
      { listed: true },
    )

    return { sessionScopes: await sessions.sessionScopes(session) }
  }

  const revokeSession = async (
    params: unknown,
    context: DappRequestContext,
  ): Promise<Caip285RevokeSessionResult> => {
    // A disconnect needs no answer from the person, so its wait is not listed.
    const session = await unlockedSession(
      isRecord(params) ? optionalSessionId(params) : undefined,
      context,
      { listed: false },
    )

    await sessions.update(
      model =>
        registry.revokeDappSession({ accountModel: model, sessionId: session.id }).accountModel,
      { quiet: session.id },
    )

    return true
  }

  return {
    async listSessions() {
      return Object.values((await sessions.read()).dappSessions).map(session => ({
        expiresAt: session.expiresAt,
        sessionId: session.id,
      }))
    },
    request: (async (request, context = {}) => {
      const method: string = request.method

      switch (method) {
        case CAIP_METHODS.createSession:
          return createSession(request.params, context)
        case CAIP_METHODS.invokeMethod:
          return invokeMethod(request.params, context)
        case CAIP_METHODS.getSession:
          return getSession(request.params, context)
        case CAIP_METHODS.revokeSession:
          return revokeSession(request.params, context)
        default:
          throw new WalletRpcUnsupportedMethodError(method)
      }
    }) as DappProvider['request'],
    subscribe: sessions.subscribe,
  }
}

function optionalSessionId(params: Record<string, unknown>): string | undefined {
  const { sessionId } = params

  if (sessionId !== undefined && typeof sessionId !== 'string') {
    throw dappErrors.invalidParams('sessionId must be a string.')
  }

  return sessionId
}

/**
 * The chains of CAIP-25 `scopes`. Since the 2025-08 revision every scope object is keyed by a
 * CAIP-2 chain id ("Removed Namespace-scoped `scopeObjects`"). CAIP-25 has no malformed-request
 * code for a namespace-keyed scope, so it is the JSON-RPC invalid-params error.
 */
function requestedChains(scopes: unknown): Map<string, RequestedChain> {
  if (!isRecord(scopes) || Object.keys(scopes).length === 0) {
    throw dappErrors.invalidParams('scopes must contain one or more scope objects.')
  }

  const requested = new Map<string, RequestedChain>()

  for (const [scopeString, scope] of Object.entries(scopes)) {
    if (!isRecord(scope) || !isStringArray(scope.methods) || !isStringArray(scope.notifications)) {
      throw dappErrors.invalidParams(`Scope "${scopeString}" needs methods and notifications.`)
    }

    if (!parseCaip2ChainId(scopeString)) {
      throw dappErrors.invalidParams(`Scope "${scopeString}" is not keyed by a CAIP-2 chain id.`)
    }

    requested.set(scopeString, { methods: new Set(scope.methods) })
  }

  return requested
}

/**
 * The account groups the stored sessions of the same verified origin hold, for a dapp that pairs
 * again. Only a Verify-VALID origin on both sides counts; a self-declared `metadata.url` never.
 */
function connectedAccountGroupIds(
  accountModel: AccountModelState,
  requester: DappRequester,
): AccountGroupId[] {
  if (requester.verified.validation !== 'VALID') return []

  return Object.values(accountModel.dappSessions)
    .filter(
      session =>
        session.requester.verified.validation === 'VALID' &&
        session.requester.verified.origin === requester.verified.origin,
    )
    .flatMap(session => session.accountGroupIds)
}

const REQUESTER_VALIDATIONS: readonly DappRequester['verified']['validation'][] = [
  'VALID',
  'INVALID',
  'UNKNOWN',
]

/** The requester as the session keeps it: the known fields of the shapes the transport passes. */
function toStoredRequester(requester: DappRequester): DappRequester {
  const metadata: Record<string, unknown> = isRecord(requester.metadata) ? requester.metadata : {}
  const verified: Record<string, unknown> = isRecord(requester.verified) ? requester.verified : {}
  const validation = REQUESTER_VALIDATIONS.find(known => known === verified.validation)

  return {
    metadata: {
      ...(typeof metadata.description === 'string' ? { description: metadata.description } : {}),
      icons: Array.isArray(metadata.icons)
        ? metadata.icons.filter((icon): icon is string => typeof icon === 'string')
        : [],
      name: typeof metadata.name === 'string' ? metadata.name : '',
      url: typeof metadata.url === 'string' ? metadata.url : '',
    },
    verified: {
      ...(typeof verified.isScam === 'boolean' ? { isScam: verified.isScam } : {}),
      origin: typeof verified.origin === 'string' ? verified.origin : '',
      validation: validation ?? 'UNKNOWN',
    },
  }
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

/** The accounts the person approved, in group order; without an answer, the selected one. */
function grantedAccountGroupIds(
  accountGroups: AccountGroupRecord[],
  selectedAccountGroupId: AccountGroupId | undefined,
  result: DappConnectResult | undefined,
): AccountGroupId[] {
  const chosen = result?.grantedAccountGroupIds

  if (!chosen) return selectedAccountGroupId ? [selectedAccountGroupId] : []

  const chosenSet = new Set<string>(chosen)

  return accountGroups.map(group => group.id).filter(id => chosenSet.has(id))
}
