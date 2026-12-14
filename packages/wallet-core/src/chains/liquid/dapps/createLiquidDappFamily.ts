import type { ConfirmationQueue } from '../../../confirmations/createConfirmationQueue'
import type { DappChainFamily } from '../../../dapps/contract'
import { dappAuthorizationErrors } from '../../../dapps/errors'
import type { KeyManagerStore } from '../../../key-manager/storage/keyManagerStore'
import type { CryptoPort, WalletEvents } from '../../../ports'
import { isRecord } from '../../../shared/guards'
import { addUnlockedChainRecord } from '../../chain-store/addChainRecord'
import type { SecureChainStore } from '../../chain-store/secureChainStore'
import { buildLiquidDappAccountScope } from '../application/dappAccountScope'
import { parseDappChainProposal } from '../chains/dappChainProposal'
import {
  type LiquidChainRecord,
  liquidChainLabel,
  parseLiquidChainRecord,
} from '../chains/LiquidChainRecord'
import { resolveUnlockedLiquidChain } from '../chains/resolveLiquidChain'
import type { LiquidChainGroup } from '../contract'
import { LIQUID_NAMESPACE } from '../domain/LiquidChain'
import { LIQUID_WALLET_DESCRIPTOR_CHANGED_EVENT, LIQUID_WALLET_EVENTS } from '../domain/LiquidRpc'
import { scopedAccountIdentifier } from '../domain/scopedAccountIdentifier'
import { parseLiquidChainId } from '../domain/validation'
import type { LiquidAccounts } from '../services/accounts'
import type { LiquidPortfolioService } from '../services/portfolio'
import { LIQUID_ADD_CHAIN_CONFIRMATION_KIND } from './addChainConfirmation'
import { LIQUID_DAPP_FAMILY_ID, LIQUID_DAPP_METHODS } from './liquidDappMethods'

export type LiquidDappFamilyDependencies = {
  accounts: Pick<LiquidAccounts, 'identifiersOf'>
  chainGroup: LiquidChainGroup
  chainStore: SecureChainStore
  confirm: ConfirmationQueue['confirm']
  /** Tells the app (`chainsUpdated`) that a dapp added a network. */
  events: Pick<WalletEvents, 'emit'>
  keyManager: Pick<KeyManagerStore, 'getUnlockedState' | 'updateUnlockedState'>
  portfolio: Pick<LiquidPortfolioService, 'readSnapshot'>
  /** Generates the id of a dapp-added network. */
  random: Pick<CryptoPort, 'getRandomValues'>
}

/** Liquid as a dapp chain family: its built-in and user-added networks under `bip122`. */
export function createLiquidDappFamily({
  accounts,
  chainGroup,
  chainStore,
  confirm,
  events,
  keyManager,
  portfolio,
  random,
}: LiquidDappFamilyDependencies): DappChainFamily {
  const chainSource = { builtInChains: chainGroup.chains, chainStore }

  const knownChains = async (): Promise<LiquidChainRecord[]> => {
    const known = new Map(chainGroup.chains.map(chain => [chain.id, chain]))

    try {
      for (const stored of Object.values((await chainStore.getUnlockedChainStoreState()).chains)) {
        if (stored.chainGroupId === chainGroup.id && !known.has(stored.id)) {
          known.set(stored.id, parseLiquidChainRecord(stored))
        }
      }
    } catch {
      // A locked or unreadable store leaves the built-in chains.
    }

    return [...known.values()]
  }

  return {
    id: LIQUID_DAPP_FAMILY_ID,
    namespaces: [LIQUID_NAMESPACE],
    // The catalog entries this chain group's router serves, and the chain requests the core serves.
    methods: LIQUID_DAPP_METHODS.filter(
      method =>
        'chainRequest' in method || chainGroup.walletRpcDispatcher.methods.includes(method.id),
    ),
    events: LIQUID_WALLET_EVENTS,

    async resolveChain(chainId) {
      const chain = (await knownChains()).find(candidate => candidate.id === chainId)

      return chain ? { name: liquidChainLabel(chain) } : null
    },

    async resolveAccounts({ accountGroupIds, chainId, origin }) {
      const identifiers = await accounts.identifiersOf(chainId, accountGroupIds)

      return identifiers.map(identifier => scopedAccountIdentifier(identifier, origin))
    },

    async dispatch({ accountGroupIds, chainId, method, params, preApproved, requester }) {
      const liquidChainId = parseLiquidChainId(chainId)
      const chain = await resolveUnlockedLiquidChain(chainSource, liquidChainId)
      const keyManagerState = keyManager.getUnlockedState()

      return chainGroup.walletRpcDispatcher.dispatch(
        { method, params },
        {
          accountScope: buildLiquidDappAccountScope({
            accountGroupIds,
            accountModel: keyManagerState.accountModel,
            chainId: liquidChainId,
            origin: requester.origin,
          }),
          authorization: { isGranted: methodId => preApproved.has(methodId) },
          chain,
          confirm: (request, complete) => confirm(request, complete, requester),
          keyManagerState,
          readPortfolioSnapshot: portfolio.readSnapshot,
          requester,
          updateKeyManagerState: keyManager.updateUnlockedState,
        },
      )
    },

    parseSwitchChain(method, params) {
      if (!isRecord(params) || typeof params.chainId !== 'string' || params.chainId.length === 0) {
        throw dappAuthorizationErrors.invalidParams(`${method} requires a chainId string.`)
      }

      return params.chainId
    },

    async prepareChainAddition({ params, requester }) {
      const chain = parseDappChainProposal(params, await knownChains(), random)
      const { backend, explorerUrl, network } = chain.settings

      return {
        confirmation: {
          backendUrl: backend.url,
          ...(explorerUrl === undefined ? {} : { explorerUrl }),
          kind: LIQUID_ADD_CHAIN_CONFIRMATION_KIND,
          name: chain.name,
          network,
          requester,
          waterfalls: backend.waterfalls === true,
        },
        async commit() {
          await addUnlockedChainRecord(chainStore, chain, [chainGroup])
          events.emit('chainsUpdated')

          return { chainId: chain.id, name: liquidChainLabel(chain) }
        },
      }
    },

    // As the Jetty extension sends it: no payload after an account change, the chain after a
    // chain change.
    followUpEvents: (change, chainId) => [
      { data: change === 'chain' ? { chainId } : {}, name: LIQUID_WALLET_DESCRIPTOR_CHANGED_EVENT },
    ],
  }
}
