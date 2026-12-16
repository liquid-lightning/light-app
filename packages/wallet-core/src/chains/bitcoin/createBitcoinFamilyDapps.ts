import {
  BITCOIN_ADDRESS_INTENTIONS,
  BITCOIN_ADDRESSES_CHANGED_EVENT,
  type BitcoinAddressesChangedParams,
  parseCaip10AccountId,
  toCaip10AccountId,
} from '@repo/wallet-rpc'

import { buildDappAccountScope } from '../../dapps/dappAccountScope'
import type { KeyManagerStore } from '../../key-manager/storage/keyManagerStore'
import type { FamilyDapps } from '../FamilyDapps'
import type { BitcoinAccounts } from './adapters/bdk/createBitcoinAccounts'
import type { BitcoinRpcRouter } from './application/createBitcoinRpcRouter'
import { type BITCOIN_FAMILY, bitcoinChainLabel } from './chains/BitcoinChainRecord'

export type BitcoinFamilyDappsDependencies = {
  accounts: Pick<BitcoinAccounts, 'resolve'>
  keyManager: Pick<KeyManagerStore, 'getUnlockedState'>
  router: BitcoinRpcRouter
}

/**
 * The Bitcoin family's dapp side: the WalletConnect `bip122` methods, and accounts known by their
 * first external address (CAIP-10, as Reown names a Bitcoin account).
 */
export function createBitcoinFamilyDapps({
  accounts,
  keyManager,
  router,
}: BitcoinFamilyDappsDependencies): FamilyDapps<typeof BITCOIN_FAMILY> {
  return {
    async accountsOn(chain, accountGroupIds) {
      const groups = keyManager.getUnlockedState().accountModel.accountGroups
      const accountIds: string[] = []

      // One at a time: the first resolution of an account records it in the account model.
      for (const accountGroupId of accountGroupIds) {
        if (!groups[accountGroupId]) continue

        const { address } = await accounts.resolve(accountGroupId, chain)

        accountIds.push(toCaip10AccountId(chain.id, address))
      }

      return accountIds
    },

    chainName: bitcoinChainLabel,

    async dispatch({ accountGroupIds, chain, context, request }) {
      const keyManagerState = keyManager.getUnlockedState()

      return router.dispatch(request, {
        ...context,
        accountScope: buildDappAccountScope({
          accountGroupIds,
          accountModel: keyManagerState.accountModel,
        }),
        chain,
        keyManagerState,
      })
    },

    methods: router.methods,

    notifications: [BITCOIN_ADDRESSES_CHANGED_EVENT],

    // The session's account addresses after an account change (none while locked), in the
    // `getAccountAddresses` format; a chain change concerns no Bitcoin event.
    notificationsAfter(change) {
      if (change.event !== 'accountsChanged') return []

      const params: BitcoinAddressesChangedParams = change.accounts.flatMap(accountId => {
        const address = parseCaip10AccountId(accountId)?.address

        return address === undefined
          ? []
          : [{ address, intention: BITCOIN_ADDRESS_INTENTIONS.PAYMENT }]
      })

      return [{ method: BITCOIN_ADDRESSES_CHANGED_EVENT, params }]
    },

    readMethods: router.readMethods,
  }
}
