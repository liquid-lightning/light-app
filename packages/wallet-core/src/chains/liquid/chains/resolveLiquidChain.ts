import { WALLET_RPC_ERROR_REASONS, WalletRpcInvalidParamsError } from '../../../wallet-rpc/errors'
import type { SecureChainStore } from '../../chain-store/secureChainStore'
import { LIQUID_CHAIN_IDS, type LiquidChainId } from '../domain/LiquidChain'
import {
  LIQUID_CHAIN_GROUP_ID,
  parseLiquidChainRecord,
  type LiquidChainRecord,
} from './LiquidChainRecord'

/** Where a Liquid chain id resolves: the group's built-in chains, then the stored ones. */
export type LiquidChainSource = {
  builtInChains: readonly LiquidChainRecord[]
  chainStore: Pick<SecureChainStore, 'getUnlockedChainRecord'>
}

export function resolveLiquidChain(
  builtInChains: readonly LiquidChainRecord[],
  chainId: LiquidChainId,
): LiquidChainRecord {
  const chain = builtInChains.find(candidate => candidate.id === chainId)

  if (!chain) {
    throw new WalletRpcInvalidParamsError(
      'Unsupported Liquid chain ID.',
      {
        chainId,
        supportedChainIds: LIQUID_CHAIN_IDS,
      },
      WALLET_RPC_ERROR_REASONS.UNSUPPORTED_CHAIN,
    )
  }

  return chain
}

/** A stored record wins over the built-in one: the person may have edited a built-in network. */
export async function resolveUnlockedLiquidChain(
  { builtInChains, chainStore }: LiquidChainSource,
  chainId: LiquidChainId,
): Promise<LiquidChainRecord> {
  const storedChain = await chainStore.getUnlockedChainRecord(chainId)

  if (storedChain) {
    if (storedChain.chainGroupId !== LIQUID_CHAIN_GROUP_ID) {
      throw new WalletRpcInvalidParamsError(
        'Stored chain does not belong to the Liquid chain group.',
        {
          chainGroupId: storedChain.chainGroupId,
          chainId,
        },
        WALLET_RPC_ERROR_REASONS.UNSUPPORTED_CHAIN,
      )
    }

    return parseLiquidChainRecord(storedChain)
  }

  return resolveLiquidChain(builtInChains, chainId)
}
