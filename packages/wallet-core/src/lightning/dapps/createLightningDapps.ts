import type { AccountGroupId } from '../../accounts/account-registry/model/identifiers'
import { accountGroupName } from '../../accounts/accountGroups'
import type { ChainRecord } from '../../chains/ChainRecord'
import { buildDappAccountScope } from '../../dapps/dappAccountScope'
import type { KeyManagerStore } from '../../key-manager/storage/keyManagerStore'
import type { Logger } from '../../ports'
import { createWalletMethodRegistry } from '../../wallet-methods/createWalletMethodRegistry'
import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcResourceUnavailableError,
  WalletRpcUnauthorizedError,
} from '../../wallet-rpc/errors'
import type { WalletRpcBaseContext, WalletRpcRequest } from '../../wallet-rpc/types'
import type { LightningScope } from '../contract'
import type {
  LightningDappDispatchContext,
  LightningDappMethodContext,
  LightningDappMessages,
} from './context'
import { getLightningBalance } from './methods/getBalance'
import { getLightningInfo } from './methods/getInfo'
import { lookupLightningInvoice } from './methods/lookupInvoice'
import { makeLightningInvoice } from './methods/makeInvoice'
import { signLightningMessage, verifyLightningMessage } from './methods/messages'
import { payLightningInvoice } from './methods/payInvoice'

const LIGHTNING_DAPP_METHODS = [
  getLightningBalance,
  getLightningInfo,
  lookupLightningInvoice,
  makeLightningInvoice,
  payLightningInvoice,
  signLightningMessage,
  verifyLightningMessage,
]

/**
 * The wallet's Lightning as dapps see it: the `lightning.*` methods, served beside a chain's own
 * methods on every chain whose Lightning the provider runs, for any family.
 */
export type LightningDapps = {
  methods: readonly string[]
  /** The methods that share data without signing or spending; only these may run without asking. */
  readMethods: readonly string[]
  /** Whether the methods are served on `chain`. */
  servesChain: (chain: ChainRecord) => boolean
  /**
   * Runs `request` on the session's default account on `chain`; `lightning_not_enabled` when that
   * account has no Lightning there. `network`: the chain's name as its family shows it.
   */
  dispatch: (input: {
    accountGroupIds: readonly AccountGroupId[]
    chain: ChainRecord
    network: string
    context: WalletRpcBaseContext
    request: WalletRpcRequest
  }) => Promise<unknown>
}

export type LightningDappsDependencies = Pick<
  LightningDappMethodContext,
  'crypto' | 'lightning'
> & {
  /** The scope's Lightning when the account enabled it on a served chain; null elsewhere. */
  enabledChain: (scope: LightningScope) => Promise<unknown>
  keyManager: Pick<KeyManagerStore, 'getUnlockedState'>
  logger: Logger
  messages: LightningDappMessages
  servesChain: (chain: ChainRecord) => boolean
}

export function createLightningDapps({
  crypto,
  enabledChain,
  keyManager,
  lightning,
  logger,
  messages,
  servesChain,
}: LightningDappsDependencies): LightningDapps {
  const registry = createWalletMethodRegistry<
    LightningDappDispatchContext,
    LightningDappMethodContext
  >(LIGHTNING_DAPP_METHODS, context => ({ ...context, crypto, lightning, messages }), logger)

  return {
    async dispatch({ accountGroupIds, chain, context, network, request }) {
      const { accountModel } = keyManager.getUnlockedState()
      const target = buildDappAccountScope({ accountGroupIds, accountModel }).default

      if (!target) {
        throw new WalletRpcUnauthorizedError(
          'account',
          'No authorized account is available for this session.',
        )
      }

      const scope = { accountGroupId: target.accountGroupId, chainId: chain.id }

      if ((await enabledChain(scope)) === null) {
        throw new WalletRpcResourceUnavailableError(
          'Lightning is not on for this account.',
          undefined,
          WALLET_RPC_ERROR_REASONS.LIGHTNING_NOT_ENABLED,
        )
      }

      return registry.dispatch(request, {
        ...context,
        account: accountGroupName(accountModel, target.accountGroupId, target.accountGroupIndex),
        network,
        scope,
      })
    },
    methods: registry.methods,
    readMethods: registry.readMethods,
    servesChain,
  }
}
