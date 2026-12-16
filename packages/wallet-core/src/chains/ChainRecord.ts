import type { ChainFamily, ChainFamilyModels } from './families'

export type ChainId = string

/** A network of the family `F`. */
export type ChainRecordOf<F extends ChainFamily> = {
  family: F
  id: ChainId
  name: string
  settings: ChainFamilyModels[F]['chainSettings']
}

/** A network of any family: narrows on `family`. */
export type ChainRecord = { [F in ChainFamily]: ChainRecordOf<F> }[ChainFamily]

/** A network of the family `F` before it is added: its id is read from the network itself. */
export type ChainDraftOf<F extends ChainFamily> = Omit<ChainRecordOf<F>, 'id'>

/** A network of any family before it is added: narrows on `family`. */
export type ChainDraft = { [F in ChainFamily]: ChainDraftOf<F> }[ChainFamily]
