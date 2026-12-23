import type { ChainDraft, ChainId, ChainRecord } from './ChainRecord'
import type { ChainFamily } from './families'

/** The wallet's networks, and the selected one of each family. */
export type ChainsState = {
  chains: ChainRecord[]
  selected: Record<ChainFamily, ChainId>
  /** Whether the selected networks are the test ones: every family's, or none's. */
  isTest: boolean
}

export type SetTestNetworksInput = {
  isTest: boolean
}

export type SetSelectedChainInput = {
  chainId: ChainId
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
