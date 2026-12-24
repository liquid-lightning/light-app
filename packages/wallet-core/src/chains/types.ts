import type { ChainDraft, ChainId, ChainRecord } from './ChainRecord'

/** The wallet's networks, and the ones it shows. */
export type ChainsState = {
  chains: ChainRecord[]
  /**
   * The networks shown, by family in `CHAIN_FAMILIES` order, then in the order of `chains`; never
   * empty. Real and test coins never mix: every main network, or the test ones turned on.
   */
  selected: ChainId[]
  /** Whether the shown networks are the test ones. */
  isTest: boolean
}

export type SetTestNetworksInput = {
  isTest: boolean
}

export type SetTestChainShownInput = {
  chainId: ChainId
  isShown: boolean
}

export type UpdateChainInput = {
  chain: ChainRecord
}

/**
 * A network to add, of the family its `family` names; its id is read from the network
 * itself (`ChainFamilyModule.identifyChain`).
 */
export type AddChainInput = {
  chain: ChainDraft
}

/** The id the added network got, and the wallet's networks with it. */
export type AddChainResult = {
  chainId: ChainId
  chains: ChainsState
}

export type RemoveChainInput = {
  chainId: ChainId
}
