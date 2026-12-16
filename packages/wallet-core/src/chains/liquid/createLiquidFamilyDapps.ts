import { parseCaip10AccountId } from '@repo/wallet-rpc'

import { buildDappAccountScope } from '../../dapps/dappAccountScope'
import type { KeyManagerStore } from '../../key-manager/storage/keyManagerStore'
import type { PortfolioData, WalletScope } from '../../wallet/types'
import type { FamilyDapps } from '../FamilyDapps'
import type { LiquidRpcRouter } from './application/createLiquidRpcRouter'
import { type LIQUID_FAMILY, liquidChainLabel } from './chains/LiquidChainRecord'
import {
  LIQUID_ACCOUNTS_CHANGED_EVENT,
  LIQUID_CHAIN_CHANGED_EVENT,
  LIQUID_WALLET_DESCRIPTOR_CHANGED_EVENT,
  LIQUID_WALLET_EVENTS,
} from './domain/LiquidRpc'
import type { LiquidAccounts } from './services/accounts'

export type LiquidFamilyDappsDependencies = {
  accounts: Pick<LiquidAccounts, 'dappAccountIdsOf'>
  keyManager: Pick<KeyManagerStore, 'getUnlockedState' | 'updateUnlockedState'>
  /** The last scanned portfolio of an account on a chain, for dapp reads. */
  readPortfolioSnapshot: (scope: WalletScope) => Promise<{ data: PortfolioData } | null>
  walletRpcDispatcher: LiquidRpcRouter
}

/** The Liquid family's dapp side: Jetty's notifications and the bip122 CAIP-10 accounts. */
export function createLiquidFamilyDapps({
  accounts,
  keyManager,
  readPortfolioSnapshot,
  walletRpcDispatcher,
}: LiquidFamilyDappsDependencies): FamilyDapps<typeof LIQUID_FAMILY> {
  return {
    accountsOn: accounts.dappAccountIdsOf,

    chainName: liquidChainLabel,

    async dispatch({ accountGroupIds, chain, context, request }) {
      const keyManagerState = keyManager.getUnlockedState()

      return walletRpcDispatcher.dispatch(request, {
        ...context,
        accountScope: buildDappAccountScope({
          accountGroupIds,
          accountModel: keyManagerState.accountModel,
        }),
        chain,
        keyManagerState,
        readPortfolioSnapshot: (accountGroupId, snapshotChainId) =>
          readPortfolioSnapshot({ accountGroupId, chainId: snapshotChainId }),
        updateKeyManagerState: keyManager.updateUnlockedState,
      })
    },

    methods: walletRpcDispatcher.methods,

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

    readMethods: walletRpcDispatcher.readMethods,
  }
}
