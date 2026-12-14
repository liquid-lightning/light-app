import { parseCaip10AccountId } from '@repo/wallet-rpc'

import type { KeyManagerStore } from '../../key-manager/storage/keyManagerStore'
import type { SecureChainStore } from '../chain-store/secureChainStore'
import type { ChainGroupDapps } from '../ChainGroup'
import { buildLiquidDappAccountScope } from './application/dappAccountScope'
import { liquidChainLabel, parseLiquidChainRecord } from './chains/LiquidChainRecord'
import { resolveUnlockedLiquidChain } from './chains/resolveLiquidChain'
import type { LiquidChainGroup } from './contract'
import {
  LIQUID_ACCOUNTS_CHANGED_EVENT,
  LIQUID_CHAIN_CHANGED_EVENT,
  LIQUID_WALLET_DESCRIPTOR_CHANGED_EVENT,
  LIQUID_WALLET_EVENTS,
} from './domain/LiquidRpc'
import { parseLiquidChainId } from './domain/validation'
import type { LiquidAccounts } from './services/accounts'
import type { LiquidPortfolioService } from './services/portfolio'

export type LiquidChainGroupDappsDependencies = {
  accounts: Pick<LiquidAccounts, 'dappAccountIdsOf'>
  chainGroup: Pick<LiquidChainGroup, 'chains' | 'walletRpcDispatcher'>
  chainStore: SecureChainStore
  keyManager: Pick<KeyManagerStore, 'getUnlockedState' | 'updateUnlockedState'>
  portfolio: Pick<LiquidPortfolioService, 'readSnapshot'>
}

/** The Liquid chain group's dapp side: Jetty's notifications and the bip122 CAIP-10 accounts. */
export function createLiquidChainGroupDapps({
  accounts,
  chainGroup,
  chainStore,
  keyManager,
  portfolio,
}: LiquidChainGroupDappsDependencies): ChainGroupDapps {
  const chainSource = { builtInChains: chainGroup.chains, chainStore }

  return {
    accountsOn: (chainId, accountGroupIds) => accounts.dappAccountIdsOf(chainId, accountGroupIds),

    chainName: chain => liquidChainLabel(parseLiquidChainRecord(chain)),

    async dispatch({ accountGroupIds, chainId, context, request }) {
      const chain = await resolveUnlockedLiquidChain(chainSource, parseLiquidChainId(chainId))
      const keyManagerState = keyManager.getUnlockedState()

      return chainGroup.walletRpcDispatcher.dispatch(request, {
        ...context,
        accountScope: buildLiquidDappAccountScope({
          accountGroupIds,
          accountModel: keyManagerState.accountModel,
        }),
        chain,
        keyManagerState,
        readPortfolioSnapshot: portfolio.readSnapshot,
        updateKeyManagerState: keyManager.updateUnlockedState,
      })
    },

    notifications: LIQUID_WALLET_EVENTS,

    // As the Jetty extension sends them: the addresses (EIP-1193 style), then the descriptor
    // change with no payload after an account change and with the chain after a chain change;
    // a lock or unlock changes no account, so no descriptor change follows it.
    notificationsAfter(change, chainId) {
      if (change.event === 'chainChanged') {
        return [
          { method: LIQUID_CHAIN_CHANGED_EVENT, params: chainId },
          { method: LIQUID_WALLET_DESCRIPTOR_CHANGED_EVENT, params: { chainId } },
        ]
      }

      const addresses = change.accounts.flatMap(accountId => {
        const address = parseCaip10AccountId(accountId)?.address

        return address === undefined ? [] : [address]
      })

      return [
        { method: LIQUID_ACCOUNTS_CHANGED_EVENT, params: addresses },
        ...(change.cause ? [] : [{ method: LIQUID_WALLET_DESCRIPTOR_CHANGED_EVENT, params: {} }]),
      ]
    },
  }
}
