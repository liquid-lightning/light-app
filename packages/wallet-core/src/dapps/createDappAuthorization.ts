import type { AccountRegistry } from '../accounts/account-registry/AccountRegistry'
import type { AccountGroupRecord } from '../accounts/account-registry/model/account-group'
import type { AccountModelState } from '../accounts/account-registry/model/account-model'
import type { DappSessionScope } from '../accounts/account-registry/model/dapp-session'
import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import {
  CAIP25_METHODS,
  type Caip25CreateSessionParams,
  type Caip25CreateSessionResult,
  type Caip25GetSessionResult,
  type Caip25RevokeSessionResult,
  type Caip25Scopes,
  type Caip27InvokeMethodParams,
  mergeRequestedScopes,
  toCaip25ScopedProperties,
  toCaip25Scopes,
} from '../caip25'
import type { Clock, Logger, WalletEvents } from '../ports'
import { isRecord } from '../shared/guards'
import type { ConfirmationDecision, ConfirmationRequest } from '../wallet-rpc/confirmation'
import {
  buildDappConnectAccounts,
  connectedAccountGroupIdsForOrigin,
  listConnectableAccountGroups,
  trySelectedAccountGroupId,
} from './connectableAccounts'
import {
  DAPP_ADD_CHAIN_CONFIRMATION_KIND,
  DAPP_CONNECT_CONFIRMATION_KIND,
  DAPP_SWITCH_CHAIN_CONFIRMATION_KIND,
  type DappAddChainConfirmationData,
  type DappConnectConfirmationData,
  type DappConnectResult,
  type DappSwitchChainConfirmationData,
} from './connectConfirmation'
import { DappAuthorizationError, dappAuthorizationErrors, WALLET_LOCKED_MESSAGE } from './errors'
import { isPreApprovable, preApprovedOnly } from './methodPolicyPresentation'

/** How long a dapp stays connected without reconnecting. */
export const DAPP_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000

export type SupportedDappScope = {
  chains: string[]
  events: string[]
  methods: string[]
}

export type PreparedChainAddition = Omit<DappAddChainConfirmationData, 'kind' | 'origin'> & {
  commit: () => Promise<string>
}

export type DappRequestDispatch = (request: {
  accountGroupIds: readonly string[]
  chainId: string
  grantedMethods: Record<string, boolean>
  method: string
  origin: string
  params: unknown
}) => Promise<unknown>

export type DappConfirm = <TResult = unknown>(
  request: ConfirmationRequest,
) => Promise<ConfirmationDecision<TResult>>

export type DappAuthorizationDependencies = {
  clock: Clock
  confirm: DappConfirm
  dispatch: DappRequestDispatch
  events: Pick<WalletEvents, 'emit'>
  /** The unlocked account model, or null while locked. */
  getAccountModel: () => AccountModelState | null
  logger: Pick<Logger, 'warn'>
  prepareChainAddition?: (params: unknown) => Promise<PreparedChainAddition>
  registry: AccountRegistry
  resolveKnownChain?: (chainId: string) => Promise<{ name: string } | null>
  resolveSupportedScope: (
    requested: Caip25Scopes,
  ) => SupportedDappScope | Promise<SupportedDappScope>
  resolveConnectedAccountIds?: (
    chainId: string,
    accountGroupIds: readonly string[],
  ) => Promise<string[]>
  scopeAccountIdentifier?: (accountIdentifier: string, origin: string) => string
  updateAccountModel: (
    update: (accountModel: AccountModelState) => AccountModelState,
  ) => Promise<AccountModelState>
  sessionTtlMs?: number | null
  /** Resolves once the wallet is unlocked; rejects (4900) when it stays locked. */
  waitForUnlock: () => Promise<void>
}

/** The CAIP-25 / CAIP-27 entry points a dapp transport calls. */
export type DappAuthorization = {
  addChain: (input: { origin: string | null; params: unknown }) => Promise<{ chainId: string }>
  createSession: (input: {
    origin: string | null
    params: unknown
  }) => Promise<Caip25CreateSessionResult>
  getSession: (input: { origin: string | null; params?: unknown }) => Caip25GetSessionResult
  invokeMethod: (input: { origin: string | null; params: unknown }) => Promise<unknown>
  revokeSession: (input: {
    origin: string | null
    params?: unknown
  }) => Promise<Caip25RevokeSessionResult>
  switchChain: (input: { origin: string | null; params: unknown }) => Promise<{ chainId: string }>
}

export function createDappAuthorization(
  dependencies: DappAuthorizationDependencies,
): DappAuthorization {
  const {
    clock,
    confirm,
    dispatch,
    events,
    getAccountModel,
    logger,
    prepareChainAddition,
    registry,
    resolveConnectedAccountIds,
    resolveKnownChain,
    resolveSupportedScope,
    scopeAccountIdentifier = accountIdentifier => accountIdentifier,
    updateAccountModel,
    sessionTtlMs = null,
    waitForUnlock,
  } = dependencies

  const unlockedAccountModel = async (): Promise<AccountModelState> => {
    await waitForUnlock()

    return requireUnlocked(getAccountModel())
  }

  const findSession = (accountModel: AccountModelState, origin: string) =>
    registry.findDappSession(accountModel, { origin })

  const requireSession = (accountModel: AccountModelState, origin: string) => {
    const session = findSession(accountModel, origin)

    if (!session) {
      throw dappAuthorizationErrors.unauthorized(
        `No active session. Call "${CAIP25_METHODS.createSession}" first.`,
      )
    }

    return session
  }

  const runCreateSession = async ({
    origin,
    params,
  }: {
    origin: string | null
    params: unknown
  }): Promise<Caip25CreateSessionResult> => {
    const requestingOrigin = requireOrigin(origin)
    const initialModel = await unlockedAccountModel()

    const requested = mergeRequestedScopes(asCreateSessionParams(params))
    const supported = await resolveSupportedScope(requested)

    if (supported.chains.length === 0) {
      throw dappAuthorizationErrors.unsupportedScopes(
        'None of the requested chains are supported.',
        { requested: Object.keys(requested) },
      )
    }

    const connectedAccountGroupIds = connectedAccountGroupIdsForOrigin(
      registry,
      initialModel,
      requestingOrigin,
    )
    const connectData: DappConnectConfirmationData = {
      accounts: buildDappConnectAccounts(initialModel, registry, connectedAccountGroupIds),
      chains: supported.chains,
      kind: DAPP_CONNECT_CONFIRMATION_KIND,
      methods: supported.methods,
      networks: await Promise.all(
        supported.chains.map(
          async chainId => (await resolveKnownChain?.(chainId))?.name ?? chainId,
        ),
      ),
      origin: requestingOrigin,
    }

    const decision = await confirm<DappConnectResult>({
      data: connectData,
      message: requestingOrigin,
      requester: { origin: requestingOrigin },
      title: 'Connect this dapp?',
    })

    if (!decision.approved) {
      throw dappAuthorizationErrors.userRejected('User rejected the connection request.')
    }

    const accountModel = requireUnlocked(getAccountModel())
    const accountGroups = listConnectableAccountGroups(accountModel)
    const currentAccountGroupId = trySelectedAccountGroupId(registry, accountModel)

    const scope: DappSessionScope = {
      accountGroupIds: resolveGrantedAccountGroupIds(
        accountGroups,
        currentAccountGroupId,
        decision.result,
      ),
      chainAccountIds: [],
      chains: supported.chains,
      events: supported.events,
      methods: resolveGrantedMethods(supported.methods, decision.result),
    }

    const accountsByChain: Record<string, string[]> = resolveConnectedAccountIds
      ? Object.fromEntries(
          await Promise.all(
            supported.chains.map(async chainId => [
              chainId,
              await resolveConnectedAccountIds(chainId, scope.accountGroupIds)
                .then(ids => ids.map(id => scopeAccountIdentifier(id, requestingOrigin)))
                // The session is granted anyway; the chain lists no accounts until they resolve.
                .catch((error: unknown) => {
                  logger.warn('[dapps] Could not resolve the connected accounts', {
                    chainId,
                    error,
                  })

                  return []
                }),
            ]),
          ),
        )
      : {}

    const sessionScopes = toCaip25Scopes(scope, accountsByChain)
    const scopedProperties = toCaip25ScopedProperties(scope)

    const createdAt = clock.now()
    const expiresAt = sessionTtlMs === null ? undefined : createdAt + sessionTtlMs

    await updateAccountModel(model => {
      const cleared = revokeSessionsForOrigin(registry, model, requestingOrigin)

      return registry.grantDappSession({
        accountModel: cleared,
        createdAt,
        expiresAt,
        origin: requestingOrigin,
        scope,
      }).accountModel
    })

    return { scopedProperties, sessionScopes }
  }

  const getSession = ({ origin }: { origin: string | null }): Caip25GetSessionResult => {
    const accountModel = origin ? getAccountModel() : null
    const session = accountModel && origin ? findSession(accountModel, origin) : null

    if (!session || !accountModel || !origin) return { sessionScopes: {} }

    return {
      scopedProperties: toCaip25ScopedProperties(session.scope),
      sessionScopes: toCaip25Scopes(
        session.scope,
        resolveSessionAccountsByChain(accountModel, session.scope, id =>
          scopeAccountIdentifier(id, origin),
        ),
      ),
    }
  }

  const revokeSession = async ({
    origin,
  }: {
    origin: string | null
  }): Promise<Caip25RevokeSessionResult> => {
    const accountModel = origin ? getAccountModel() : null

    if (!origin || !accountModel) return { revoked: false }
    if (sessionIdsForOrigin(accountModel, origin).length === 0) return { revoked: false }

    await updateAccountModel(model => revokeSessionsForOrigin(registry, model, origin))

    events.emit('wallet_sessionChanged')

    return { revoked: true }
  }

  const invokeMethod = async ({
    origin,
    params,
  }: {
    origin: string | null
    params: unknown
  }): Promise<unknown> => {
    const invocation = parseInvokeParams(params)
    const requestingOrigin = requireOrigin(origin)
    // A dapp may poll its reads; while the wallet is locked they fail rather than prompting.
    const accountModel = isPreApprovable(invocation.request.method)
      ? requireUnlocked(getAccountModel())
      : await unlockedAccountModel()

    const session = requireSession(accountModel, requestingOrigin)

    if (!session.scope.chains.includes(invocation.scope)) {
      throw dappAuthorizationErrors.unauthorized(
        `Scope "${invocation.scope}" is not authorized for this session.`,
      )
    }

    if (!Object.hasOwn(session.scope.methods, invocation.request.method)) {
      throw dappAuthorizationErrors.unauthorized(
        `Method "${invocation.request.method}" is not authorized for this session.`,
      )
    }

    return dispatch({
      accountGroupIds: session.scope.accountGroupIds,
      chainId: invocation.scope,
      grantedMethods: preApprovedOnly(session.scope.methods),
      method: invocation.request.method,
      origin: requestingOrigin,
      params: invocation.request.params,
    })
  }

  const inFlightCreateSessions = new Map<string, Promise<Caip25CreateSessionResult>>()

  const createSession = async (input: {
    origin: string | null
    params: unknown
  }): Promise<Caip25CreateSessionResult> => {
    const requestingOrigin = requireOrigin(input.origin)
    const existing = inFlightCreateSessions.get(requestingOrigin)

    if (existing) return existing

    const pending = runCreateSession(input).finally(() => {
      inFlightCreateSessions.delete(requestingOrigin)
    })

    inFlightCreateSessions.set(requestingOrigin, pending)

    return pending
  }

  const addChain = async ({
    origin,
    params,
  }: {
    origin: string | null
    params: unknown
  }): Promise<{ chainId: string }> => {
    const requestingOrigin = requireOrigin(origin)

    requireSession(await unlockedAccountModel(), requestingOrigin)

    if (!prepareChainAddition) {
      throw dappAuthorizationErrors.invalidParams('Adding chains is not supported.')
    }

    let prepared: PreparedChainAddition

    try {
      prepared = await prepareChainAddition(params)
    } catch (error) {
      if (error instanceof DappAuthorizationError) throw error

      throw dappAuthorizationErrors.invalidParams(
        error instanceof Error ? error.message : 'Invalid wallet_addChain parameters.',
        undefined,
        { cause: error },
      )
    }

    const { commit, ...shown } = prepared
    const data: DappAddChainConfirmationData = {
      ...shown,
      kind: DAPP_ADD_CHAIN_CONFIRMATION_KIND,
      origin: requestingOrigin,
    }

    const decision = await confirm({
      data,
      message: requestingOrigin,
      requester: { origin: requestingOrigin },
      title: 'Add this network?',
    })

    if (!decision.approved) {
      throw dappAuthorizationErrors.userRejected('User rejected the add-chain request.')
    }

    requireUnlocked(getAccountModel())

    return { chainId: await commit() }
  }

  const switchChain = async ({
    origin,
    params,
  }: {
    origin: string | null
    params: unknown
  }): Promise<{ chainId: string }> => {
    const requestingOrigin = requireOrigin(origin)
    const chainId = parseSwitchChainParams(params)
    const accountModel = await unlockedAccountModel()

    const session = requireSession(accountModel, requestingOrigin)

    if (session.scope.chains.includes(chainId)) {
      return { chainId }
    }

    const known = resolveKnownChain ? await resolveKnownChain(chainId) : null

    if (!known) {
      throw dappAuthorizationErrors.unrecognizedChain(
        `Chain "${chainId}" is not recognized. Call "wallet_addChain" first.`,
        { chainId },
      )
    }

    const decision = await confirm({
      data: {
        chainId,
        chainName: known.name,
        kind: DAPP_SWITCH_CHAIN_CONFIRMATION_KIND,
        origin: requestingOrigin,
      } satisfies DappSwitchChainConfirmationData,
      message: requestingOrigin,
      requester: { origin: requestingOrigin },
      title: 'Use this network?',
    })

    if (!decision.approved) {
      throw dappAuthorizationErrors.userRejected('User rejected the switch-chain request.')
    }

    if (resolveConnectedAccountIds) {
      // Derives the accounts on the new chain ahead of use; on failure they derive when asked.
      await resolveConnectedAccountIds(chainId, session.scope.accountGroupIds).catch(() => [])
    }

    requireUnlocked(getAccountModel())

    await updateAccountModel(model => {
      const current = model.dappSessions[session.id]

      if (!current || findSession(model, requestingOrigin)?.id !== session.id) {
        throw dappAuthorizationErrors.unauthorized(
          'The session ended before the network change was approved.',
        )
      }

      const now = clock.now()

      return {
        ...model,
        dappSessions: {
          ...model.dappSessions,
          [session.id]: {
            ...current,
            scope: {
              ...current.scope,
              chains: [...new Set([...current.scope.chains, chainId])],
            },
            updatedAt: now,
          },
        },
        updatedAt: now,
      }
    })

    events.emit('wallet_sessionChanged')

    return { chainId }
  }

  return { addChain, createSession, getSession, invokeMethod, revokeSession, switchChain }
}

function parseSwitchChainParams(params: unknown): string {
  if (!isRecord(params) || typeof params.chainId !== 'string' || params.chainId.length === 0) {
    throw dappAuthorizationErrors.invalidParams('wallet_switchChain requires a chainId string.')
  }

  return params.chainId
}

function resolveGrantedMethods(
  supportedMethods: string[],
  result: DappConnectResult | undefined,
): Record<string, boolean> {
  const selected = result?.grantedMethods

  return Object.fromEntries(
    supportedMethods.map(method => [
      method,
      (selected?.includes(method) ?? false) && isPreApprovable(method),
    ]),
  )
}

function requireOrigin(origin: string | null): string {
  if (!origin) {
    throw dappAuthorizationErrors.unauthorized('Could not determine the requesting dapp origin.')
  }

  return origin
}

function requireUnlocked(accountModel: AccountModelState | null): AccountModelState {
  if (!accountModel) {
    throw dappAuthorizationErrors.walletLocked(WALLET_LOCKED_MESSAGE)
  }

  return accountModel
}

function resolveSessionAccountsByChain(
  accountModel: AccountModelState,
  scope: DappSessionScope,
  present: (accountIdentifier: string) => string,
): Record<string, string[]> {
  const accountsByChain: Record<string, string[]> = {}

  for (const chainId of scope.chains) {
    const accountIds: string[] = []

    for (const accountGroupId of scope.accountGroupIds) {
      const chainAccount = Object.values(accountModel.chainAccounts).find(
        candidate => candidate.chainId === chainId && candidate.accountGroupId === accountGroupId,
      )

      if (chainAccount) accountIds.push(present(chainAccount.accountIdentifier))
    }

    accountsByChain[chainId] = accountIds
  }

  return accountsByChain
}

function asCreateSessionParams(params: unknown): Caip25CreateSessionParams {
  return isRecord(params) ? (params as Caip25CreateSessionParams) : {}
}

function parseInvokeParams(params: unknown): Caip27InvokeMethodParams {
  if (!isRecord(params)) {
    throw dappAuthorizationErrors.invalidParams('wallet_invokeMethod params must be an object.')
  }

  const scope = params.scope
  const request = params.request

  if (typeof scope !== 'string' || scope.length === 0) {
    throw dappAuthorizationErrors.invalidParams('wallet_invokeMethod requires a scope string.')
  }

  if (!isRecord(request) || typeof request.method !== 'string') {
    throw dappAuthorizationErrors.invalidParams('wallet_invokeMethod requires request.method.')
  }

  return {
    request: { method: request.method, params: request.params },
    scope,
    sessionId: typeof params.sessionId === 'string' ? params.sessionId : undefined,
  }
}

function resolveGrantedAccountGroupIds(
  accountGroups: AccountGroupRecord[],
  currentAccountGroupId: AccountGroupId | undefined,
  result: DappConnectResult | undefined,
): AccountGroupId[] {
  const selected = result?.grantedAccountGroupIds

  if (!selected) {
    return currentAccountGroupId ? [currentAccountGroupId] : []
  }

  const selectedSet = new Set<string>(selected)

  return accountGroups.map(group => group.id).filter(id => selectedSet.has(id))
}

function sessionIdsForOrigin(accountModel: AccountModelState, origin: string) {
  return Object.values(accountModel.dappSessions)
    .filter(session => session.origin === origin)
    .map(session => session.id)
}

function revokeSessionsForOrigin(
  registry: AccountRegistry,
  accountModel: AccountModelState,
  origin: string,
): AccountModelState {
  return sessionIdsForOrigin(accountModel, origin).reduce(
    (model, sessionId) =>
      registry.revokeDappSession({ accountModel: model, sessionId }).accountModel,
    accountModel,
  )
}
