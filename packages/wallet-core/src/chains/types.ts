import type { ChainId, ChainRecord } from './ChainRecord'

export type ChainsState = {
  chains: ChainRecord[]
  selectedChainId: ChainId
}

export type SetSelectedChainInput = {
  chainId: ChainId
}

export type UpdateChainInput = {
  chain: ChainRecord
}

/** A network to add; its id is read from the network itself (see `ChainGroup.identifyChain`). */
export type AddChainInput = {
  chain: Omit<ChainRecord, 'id'>
}

/** The id the added network got, and the wallet's networks with it. */
export type AddChainResult = {
  chainId: ChainId
  chains: ChainsState
}

export type RemoveChainInput = {
  chainId: ChainId
}
