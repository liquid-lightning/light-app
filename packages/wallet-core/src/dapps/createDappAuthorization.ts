import type { AccountRegistry } from '../accounts/account-registry/AccountRegistry'
import type { AccountGroupRecord } from '../accounts/account-registry/model/account-group'
import type {
  DappSessionChainScope,
  DappSessionRecord,
} from '../accounts/account-registry/model/dapp-session'
import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import {
  CAIP25_METHODS,
  type Caip25ScopeObject,
  type Caip25Scopes,
  mergeRequestedScopes,
  toCaip25ScopedProperties,
  toCaip25Scopes,
} from '../caip25'
import type { Clock } from '../ports'
import type { ConfirmationDecision, ConfirmationRequest } from '../wallet-rpc/confirmation'
import {
  buildDappConnectAccounts,
  connectedAccountGroupIdsForOrigin,
  listConnectableAccountGroups,
  trySelectedAccountGroupId,
} from './connectableAccounts'
import {
  DAPP_CONNECT_CONFIRMATION_KIND,
  DAPP_SWITCH_CHAIN_CONFIRMATION_KIND,
  type DappConnectChain,
  type DappConnectConfirmationData,
  type DappConnectResult,
  type DappSwitchChainConfirmationData,
} from './connectConfirmation'
import type {
  DappAuthorization,
  DappChainFamily,
  DappMethodDescriptor,
  DappRequester,
  DappSessionGrant,
} from './contract'
import type { DappFamilies } from './dappFamilies'
import { type DappSessionStore, refOf } from './dappSessionStore'
import { DappAuthorizationError, dappAuthorizationErrors } from './errors'
import { requireHttpOrigin } from './requesterOrigin'

/** How long a dapp stays connected after its last request. */
export const DAPP_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000

/** A used session's lifetime is written back at most this often. */
const DAPP_SESSION_REFRESH_MS = 24 * 60 * 60 * 1000

export type DappConfirm = <TResult = unknown>(
  request: ConfirmationRequest,
) => Promise<ConfirmationDecision<TResult>>

export type DappAuthorizationDependencies = {
  clock: Clock
  confirm: DappConfirm
  families: DappFamilies
  registry: AccountRegistry
  sessions: DappSessionStore
  /** Resolves once the wallet is unlocked; rejects (4900) when it stays locked. */
  waitForUnlock: () => Promise<void>
}

type RequestedChain = DappConnectChain & { family: DappChainFamily }

export function createDappAuthorization({
  clock,
  confirm,
  families,
  registry,
  sessions,
  waitForUnlock,
}: DappAuthorizationDependencies): DappAuthorization {
  const readUnlocked = async () => {
    await waitForUnlock()

    return sessions.read()
  }

  const grantOf = async (
    session: Pick<DappSessionRecord, 'accountGroupIds' | 'expiresAt' | 'origin' | 'scopes'>,
  ): Promise<DappSessionGrant> => {
    const chainIds = Object.keys(session.scopes)
    const accounts = await Promise.all(
      chainIds.map(chainId => sessions.accountsOn(session, chainId)),
    )

    return {
      expiresAt: session.expiresAt,
      scopedProperties: toCaip25ScopedProperties(session.scopes),
      sessionScopes: toCaip25Scopes(
        session.scopes,
        Object.fromEntries(chainIds.map((chainId, i) => [chainId, accounts[i] ?? []])),
      ),
    }
  }

  /**
   * CAIP-25: the session is possible only if every required scope names chains, each owned by a
   * family that serves all of the scope's methods. Checked before asking, so an impossible request
   * never reaches the user.
   */
  const assertRequiredScopesSupported = async (required: Caip25Scopes): Promise<void> => {
    for (const [scopeString, scope] of Object.entries(required)) {
      const chainIds = chainIdsOf(scopeString, scope)

      if (chainIds.length === 0) {
        throw dappAuthorizationErrors.unsupportedScopes(
          `The required scope "${scopeString}" names no chain.`,
          { scope: scopeString },
        )
      }

      for (const chainId of chainIds) {
        const owner = await families.resolveChain(chainId)
        const served = new Set(owner?.family.methods.map(method => method.id))
        const unserved = scope.methods.filter(method => !served.has(method))

        if (!owner || unserved.length > 0) {
          throw dappAuthorizationErrors.unsupportedScopes(
            `The required chain ${chainId} or some of its methods are not supported.`,
            { chainId, ...(owner ? { methods: unserved } : {}) },
          )
        }
      }
    }
  }

  const resolveRequestedChains = async (requested: Caip25Scopes): Promise<RequestedChain[]> => {
    const methodsByChain = new Map<string, Set<string>>()

    for (const [scopeString, scope] of Object.entries(requested)) {
      for (const chainId of chainIdsOf(scopeString, scope)) {
        const methods = methodsByChain.get(chainId) ?? new Set()

        for (const method of scope.methods) methods.add(method)
        methodsByChain.set(chainId, methods)
      }
    }

    const chains: RequestedChain[] = []

    for (const [chainId, requestedMethods] of methodsByChain) {
      const owner = await families.resolveChain(chainId)

      if (!owner) continue

      chains.push({
        chainId,
        family: owner.family,
        familyId: owner.family.id,
        methods: owner.family.methods.filter(method => requestedMethods.has(method.id)),
        name: owner.name,
      })
    }

    return chains
  }

  const createSession: DappAuthorization['createSession'] = async ({
    params,
    requester,
    transport,
  }) => {
    const origin = requireHttpOrigin(requester.origin)
    const shownRequester: DappRequester = { ...requester, origin }
    const initialModel = await readUnlocked()

    await assertRequiredScopesSupported(params.requiredScopes ?? {})

    const requested = mergeRequestedScopes(params)
    const chains = await resolveRequestedChains(requested)

    if (chains.length === 0) {
      throw dappAuthorizationErrors.unsupportedScopes(
        'None of the requested chains are supported.',
        { requested: Object.keys(requested) },
      )
    }

    const data: DappConnectConfirmationData = {
      accounts: buildDappConnectAccounts(
        initialModel,
        registry,
        connectedAccountGroupIdsForOrigin(initialModel, origin),
      ),
      chains: chains.map(({ chainId, familyId, methods, name }) => ({
        chainId,
        familyId,
        methods,
        name,
      })),
      kind: DAPP_CONNECT_CONFIRMATION_KIND,
      requester: shownRequester,
    }
    const decision = await confirm<DappConnectResult>({
      data,
      message: origin,
      requester: shownRequester,
      title: 'Connect this dapp?',
    })

    if (!decision.approved) {
      throw dappAuthorizationErrors.userRejected('User rejected the connection request.')
    }

    const accountModel = await sessions.read()
    const accountGroupIds = resolveGrantedAccountGroupIds(
      listConnectableAccountGroups(accountModel),
      trySelectedAccountGroupId(registry, accountModel),
      decision.result,
    )
    const scopes: Record<string, DappSessionChainScope> = Object.fromEntries(
      chains.map(chain => [
        chain.chainId,
        {
          events: [...chain.family.events],
          familyId: chain.familyId,
          methods: grantedMethods(chain.methods, decision.result?.preApproved[chain.chainId]),
        },
      ]),
    )
    const grant = await grantOf({
      accountGroupIds,
      expiresAt: clock.now() + DAPP_SESSION_TTL_MS,
      origin,
      scopes,
    })

    return {
      ...grant,
      async commit(transportSessionId) {
        const ref = { id: transportSessionId, transport }

        await sessions.update(model => {
          if (registry.findDappSession(model, ref)) {
            throw dappAuthorizationErrors.invalidParams(
              `Session "${transportSessionId}" of ${transport} is already stored.`,
            )
          }

          const grantedAccountGroupIds = accountGroupIds.filter(id => model.accountGroups[id])

          if (grantedAccountGroupIds.length === 0) {
            throw dappAuthorizationErrors.unauthorized(
              'None of the approved accounts is in the wallet any more.',
            )
          }

          return registry.grantDappSession({
            accountModel: model,
            session: {
              accountGroupIds: grantedAccountGroupIds,
              expiresAt: grant.expiresAt,
              ...(requester.iconUrl === undefined ? {} : { iconUrl: requester.iconUrl }),
              ...(requester.name === undefined ? {} : { name: requester.name }),
              origin,
              scopes,
              transport,
              transportSessionId,
              verification: requester.verification,
            },
          }).accountModel
        })
      },
    }
  }

  const getSession: DappAuthorization['getSession'] = async ({ session }) => {
    const record = registry.findDappSession(await sessions.read(), session)

    return record ? grantOf(record) : null
  }

  /** A used session lives on; the vault is written at most once a day per session. */
  const refreshLifetime = async (record: DappSessionRecord): Promise<void> => {
    const expiresAt = clock.now() + DAPP_SESSION_TTL_MS

    if (expiresAt - record.expiresAt < DAPP_SESSION_REFRESH_MS) return

    await sessions.update(model =>
      registry.extendDappSession({ accountModel: model, expiresAt, sessionId: record.id }),
    )
  }

  /** Adds `chainId` to the session with the methods it holds on `from` that `family` serves. */
  const extendSession = async (
    record: DappSessionRecord,
    from: DappSessionChainScope,
    chainId: string,
    family: DappChainFamily,
  ): Promise<void> => {
    const scope: DappSessionChainScope = {
      events: [...family.events],
      familyId: family.id,
      methods: Object.fromEntries(
        family.methods
          .filter(method => Object.hasOwn(from.methods, method.id))
          .map(method => [method.id, method.preApprovable && from.methods[method.id] === true]),
      ),
    }

    // Derives the accounts on the new chain ahead of use; on failure they derive when asked.
    await sessions.accountsOn({ ...record, scopes: { [chainId]: scope } }, chainId)

    await sessions.update(model => {
      if (!model.dappSessions[record.id]) {
        throw dappAuthorizationErrors.unauthorized(
          'The session ended before the network change was approved.',
        )
      }

      return registry.addDappSessionChain({
        accountModel: model,
        chainId,
        scope,
        sessionId: record.id,
      }).accountModel
    })
  }

  const switchChain = async (
    record: DappSessionRecord,
    from: DappSessionChainScope,
    family: DappChainFamily,
    request: { method: string; params: unknown },
    requester: DappRequester,
  ): Promise<{ chainId: string }> => {
    const { parseSwitchChain } = family

    if (!parseSwitchChain) {
      throw dappAuthorizationErrors.invalidParams(`${request.method} is not supported.`)
    }

    const chainId = asInvalidParams(() => parseSwitchChain(request.method, request.params))

    if (record.scopes[chainId]) return { chainId }

    const owner = await families.resolveChain(chainId)

    if (!owner) {
      throw dappAuthorizationErrors.unrecognizedChain(
        `Chain "${chainId}" is not recognized. Add it first.`,
        { chainId },
      )
    }

    const decision = await confirm({
      data: {
        chainId,
        chainName: owner.name,
        kind: DAPP_SWITCH_CHAIN_CONFIRMATION_KIND,
        requester,
      } satisfies DappSwitchChainConfirmationData,
      message: requester.origin,
      requester,
      title: 'Use this network?',
    })

    if (!decision.approved) {
      throw dappAuthorizationErrors.userRejected('User rejected the switch-chain request.')
    }

    await extendSession(record, from, chainId, owner.family)

    return { chainId }
  }

  const addChain = async (
    record: DappSessionRecord,
    from: DappSessionChainScope,
    family: DappChainFamily,
    request: { method: string; params: unknown },
    requester: DappRequester,
  ): Promise<{ chainId: string }> => {
    const { prepareChainAddition } = family

    if (!prepareChainAddition) {
      throw dappAuthorizationErrors.invalidParams(`${request.method} is not supported.`)
    }

    const prepared = await prepareChainAddition({ ...request, requester }).catch(
      (error: unknown) => {
        throw toInvalidParams(error)
      },
    )
    const decision = await confirm({
      data: prepared.confirmation,
      message: requester.origin,
      requester,
      title: 'Add this network?',
    })

    if (!decision.approved) {
      throw dappAuthorizationErrors.userRejected('User rejected the add-chain request.')
    }

    await sessions.read()

    const { chainId } = await prepared.commit()

    await extendSession(record, from, chainId, family)

    return { chainId }
  }

  const invokeMethod: DappAuthorization['invokeMethod'] = async ({
    chainId,
    request,
    requester,
    session,
  }) => {
    const origin = requireHttpOrigin(requester.origin)
    const servingFamilyId = sessions.familyIdOf(session, chainId)
    const isRead =
      servingFamilyId !== undefined &&
      (families
        .byId(servingFamilyId)
        ?.methods.some(method => method.id === request.method && method.preApprovable) ??
        false)

    // A dapp may poll its reads; while the wallet is locked they fail rather than wait. A call on
    // a session the wallet has not loaded yet waits like any other.
    const accountModel = isRead ? await sessions.read() : await readUnlocked()
    const record = registry.findDappSession(accountModel, session)

    if (!record) {
      throw dappAuthorizationErrors.unauthorized(
        `No active session. Call "${CAIP25_METHODS.createSession}" first.`,
      )
    }

    if (record.origin !== origin) {
      throw dappAuthorizationErrors.unauthorized('This session belongs to another origin.')
    }

    const scope = record.scopes[chainId]

    if (!scope) {
      throw dappAuthorizationErrors.unauthorized(
        `Scope "${chainId}" is not authorized for this session.`,
      )
    }

    const family = families.byId(scope.familyId)
    const descriptor = Object.hasOwn(scope.methods, request.method)
      ? family?.methods.find(method => method.id === request.method)
      : undefined

    if (!family || !descriptor) {
      throw dappAuthorizationErrors.unauthorized(
        `Method "${request.method}" is not authorized for this session.`,
      )
    }

    await refreshLifetime(record)

    const caller: DappRequester = { ...requester, origin }

    if (descriptor.chainRequest === 'switch') {
      return switchChain(record, scope, family, request, caller)
    }

    if (descriptor.chainRequest === 'add') {
      return addChain(record, scope, family, request, caller)
    }

    return family.dispatch({
      accountGroupIds: record.accountGroupIds,
      chainId,
      method: request.method,
      params: request.params,
      preApproved: new Set(
        Object.entries(scope.methods)
          .filter(([, silent]) => silent)
          .map(([method]) => method),
      ),
      requester: caller,
    })
  }

  const revokeSession: DappAuthorization['revokeSession'] = async ({ session }) => {
    const record = registry.findDappSession(await readUnlocked(), session)

    if (!record) return { revoked: false }

    await sessions.removeQuietly(record.id)

    return { revoked: true }
  }

  const listSessions: DappAuthorization['listSessions'] = async ({ transport }) =>
    Object.values((await sessions.read()).dappSessions)
      .filter(session => session.transport === transport)
      .map(session => ({ expiresAt: session.expiresAt, session: refOf(session) }))

  return {
    createSession,
    getSession,
    invokeMethod,
    listSessions,
    revokeSession,
    subscribe: sessions.subscribe,
  }
}

/** Per offered method: whether it runs without asking; only a pre-approvable one can. */
function grantedMethods(
  offered: readonly DappMethodDescriptor[],
  preApproved: readonly string[] | undefined,
): Record<string, boolean> {
  return Object.fromEntries(
    offered.map(method => [
      method.id,
      method.preApprovable && (preApproved?.includes(method.id) ?? false),
    ]),
  )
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

/** The CAIP-2 chains a scope names: the scope string itself, or its namespace with each reference. */
function chainIdsOf(scopeString: string, scope: Caip25ScopeObject): string[] {
  return scopeString.includes(':')
    ? [scopeString]
    : (scope.references ?? []).map(reference => `${scopeString}:${reference}`)
}

function asInvalidParams<T>(parse: () => T): T {
  try {
    return parse()
  } catch (error) {
    throw toInvalidParams(error)
  }
}

/** A family's parse failure, as the dapp's invalid request; its own authorization errors pass. */
function toInvalidParams(error: unknown): DappAuthorizationError {
  if (error instanceof DappAuthorizationError) return error

  return dappAuthorizationErrors.invalidParams(
    error instanceof Error ? error.message : 'Invalid request parameters.',
    undefined,
    { cause: error },
  )
}
