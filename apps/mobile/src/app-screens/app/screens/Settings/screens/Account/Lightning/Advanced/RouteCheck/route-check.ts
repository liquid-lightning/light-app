import type { Msat, RouteCheckInput } from '@repo/wallet-core'

import { DEFAULT_FINAL_CLTV } from '../form-scalars'

/** What a route is looked for with, besides whom it leads to and how much it carries. */
export type RouteParameters = Omit<RouteCheckInput, 'destination' | 'amount'>

/** The route to look for, kept while the steps go back and forth. */
export type RouteDraft = { destination: string; amount: Msat; parameters: RouteParameters }

/** The node's own layers a check can use; others are typed by name. */
export const KNOWN_LAYERS = [
  'auto.localchans',
  'auto.no_mpp_support',
  'auto.sourcefree',
  'xpay',
] as const

// light-app's prefills (`SheetHost.kt:1956-1975`): 25,000 sat, 250 sat fee, CLTV 18, delay 2016.
export const DEFAULT_ROUTE: RouteDraft = {
  destination: '',
  amount: '25000000',
  parameters: {
    source: null,
    maxFee: '250000',
    maxDelay: 2016,
    finalCltv: DEFAULT_FINAL_CLTV,
    layers: ['auto.localchans', 'auto.no_mpp_support'],
  },
}
