import type { NetworkLike } from '@repo/wallet-native'

import type { WalletNative } from '../../../../ports'
import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcInvalidParamsError,
} from '../../../../wallet-rpc/errors'
import { LIQUID_NETWORK_KINDS, type LiquidChainRecord } from '../../chains/LiquidChainRecord'

export type LwkNetwork = NetworkLike

export function createLwkNetwork(lwk: WalletNative, chain: LiquidChainRecord): LwkNetwork {
  const { network, policyAsset } = chain.settings

  switch (network) {
    case LIQUID_NETWORK_KINDS.MAINNET:
      return lwk.Network.mainnet()
    case LIQUID_NETWORK_KINDS.TESTNET:
      return lwk.Network.testnet()
    case LIQUID_NETWORK_KINDS.REGTEST:
      return policyAsset ? lwk.Network.regtest(policyAsset) : lwk.Network.regtestDefault()
    default:
      throw new WalletRpcInvalidParamsError(
        'Unsupported Liquid network.',
        { chainId: chain.id, network },
        WALLET_RPC_ERROR_REASONS.UNSUPPORTED_CHAIN,
      )
  }
}
