import type { Msat } from '@repo/wallet-core'

import type { MoveAmount } from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveForm'

/** A send from the node to review: where to, how much, and what it takes. */
export type NodeSendMove = {
  address: string
  /** Everything free, or an exact amount. */
  amount: MoveAmount
  /** What arrives; about, when everything goes: the node takes its fee out of it. */
  arrives: Msat
  /** The network fee, about; null when unknown. */
  fee: Msat | null
}
