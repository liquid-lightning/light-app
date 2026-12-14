import type { ConfirmationQueue } from '../../../confirmations/createConfirmationQueue'
import type { DappAuthorizationDependencies } from '../../../dapps/createDappAuthorization'
import type { KeyManagerStore } from '../../../key-manager/storage/keyManagerStore'
import type { CryptoPort, WalletEvents } from '../../../ports'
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
import { LIQUID_WALLET_EVENTS } from '../domain/LiquidRpc'
import { scopedAccountIdentifier } from '../domain/scopedAccountIdentifier'
import { parseLiquidChainId } from '../domain/validation'
import type { LiquidAccounts } from './accounts'
import type { LiquidPortfolioService } from './portfolio'

export type LiquidDappsDependencies = {
  accounts: LiquidAccounts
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

/** The Liquid side of dapp authorization (was the extension's `liquidDapps` background). */
export type LiquidDapps = Pick<
  DappAuthorizationDependencies,
  | 'dispatch'
  | 'prepareChainAddition'
  | 'resolveConnectedAccountIds'
  | 'resolveKnownChain'
  | 'resolveSupportedScope'
  | 'scopeAccountIdentifier'
>

export function createLiquidDapps({
  accounts,
  chainGroup,
  chainStore,
  confirm,
  events,
  keyManager,
  portfolio,
  random,
}: LiquidDappsDependencies): LiquidDapps {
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

  const knownChainNames = async (): Promise<Map<string, string>> =>
    new Map((await knownChains()).map(chain => [chain.id, liquidChainLabel(chain)]))

  return {
    async dispatch({ accountGroupIds, chainId, grantedMethods, method, origin, params }) {
      const liquidChainId = parseLiquidChainId(chainId)
      const chain = await resolveUnlockedLiquidChain(chainSource, liquidChainId)
      const keyManagerState = keyManager.getUnlockedState()
      const requester = { origin }

      return chainGroup.walletRpcDispatcher.dispatch(
        { method, params },
        {
          accountScope: buildLiquidDappAccountScope({
            accountGroupIds,
            accountModel: keyManagerState.accountModel,
            chainId: liquidChainId,
            origin,
          }),
          authorization: { isGranted: methodId => grantedMethods[methodId] === true },
          chain,
          confirm: (request, complete) => confirm(request, complete, requester),
          keyManagerState,
          readPortfolioSnapshot: portfolio.readSnapshot,
          requester,
          updateKeyManagerState: keyManager.updateUnlockedState,
        },
      )
    },

    async prepareChainAddition(params) {
      const chain = parseDappChainProposal(params, await knownChains(), random)
      const { backend, explorerUrl, network } = chain.settings

      return {
        backendUrl: backend.url,
        ...(explorerUrl === undefined ? {} : { explorerUrl }),
        name: chain.name,
        network,
        waterfalls: backend.waterfalls === true,
        async commit() {
          await addUnlockedChainRecord(chainStore, chain, [chainGroup])
          events.emit('chainsUpdated')

          return chain.id
        },
      }
    },

    resolveConnectedAccountIds: (chainId, accountGroupIds) =>
      accounts.identifiersOf(chainId, accountGroupIds),

    async resolveKnownChain(chainId) {
      const name = (await knownChainNames()).get(chainId)

      return name === undefined ? null : { name }
    },

    async resolveSupportedScope(requested) {
      const supportedMethods = chainGroup.walletRpcDispatcher.methods
      const known = await knownChainNames()
      const chains = new Set<string>()
      const methods = new Set<string>()

      for (const [scopeString, scopeObject] of Object.entries(requested)) {
        let chainId: string

        try {
          chainId = parseLiquidChainId(scopeString)
        } catch {
          continue
        }

        if (!known.has(chainId)) continue

        chains.add(chainId)

        for (const method of scopeObject.methods) {
          if (supportedMethods.includes(method)) methods.add(method)
        }
      }

      return {
        chains: [...chains],
        events: [...LIQUID_WALLET_EVENTS],
        methods: [...methods],
      }
    },

    scopeAccountIdentifier: scopedAccountIdentifier,
  }
}
