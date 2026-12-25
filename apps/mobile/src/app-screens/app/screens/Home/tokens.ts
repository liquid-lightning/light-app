import type { AccountHoldings, AssetId, Holding } from '@repo/wallet-core'

import type { ScopedChain } from '@/api/modules/wallet'
import { sharedTokenOf, tokenAssetOn } from '@/common/chain-families'

import { positionOf } from './holdings'

type PlaceBase = {
  /** The network, with the account on it. */
  scopedChain: ScopedChain
  /** The asset the token is there. */
  assetId: AssetId
}

/** A network the account's holding of the token was read on. */
export type HeldPlace = PlaceBase & { state: 'held'; holding: Holding }

/**
 * A network shown that has the token by the app's own list: with the account's holding of it,
 * still being read, not readable, or with none of it.
 */
export type TokenPlace = HeldPlace | (PlaceBase & { state: 'loading' | 'failed' | 'none' })

/**
 * One token of the account, whatever networks it is on: only the app's own list says that two
 * assets are the same one, never a ticker. Any other asset is a token of its one network.
 */
export type Token = {
  /** The same however its networks come and go. */
  id: string
  symbol: string
  name: string
  isNative: boolean
  /** The finest of its networks': what `total` counts in. */
  decimals: number
  /** Base units of `decimals`: the sum of the networks read. */
  total: string
  /** Names the token where one asset has to: its icon, its page, what the person chose for it. */
  lead: Holding
  /** In the order of the networks shown. */
  places: readonly TokenPlace[]
}

/** Base units of an asset with `from` decimals as those of one with `to`, which has no fewer. */
export function scaleUnits(amount: string, from: number, to: number) {
  return (BigInt(amount) * 10n ** BigInt(to - from)).toString()
}

const isHeld = (place: TokenPlace): place is HeldPlace => place.state === 'held'

/** The networks the token's holding was read on. */
export function heldPlacesOf({ places }: Pick<Token, 'places'>) {
  return places.filter(isHeld)
}

function toToken(id: string, places: readonly TokenPlace[]): Token | null {
  const held = places.filter(isHeld)
  // One with money on it speaks for the token before one it was spent on.
  const lead = (held.find(({ holding }) => holding.total !== '0') ?? held[0])?.holding

  if (!lead) return null

  const decimals = Math.max(...held.map(({ holding }) => holding.decimals))

  return {
    id,
    symbol: lead.symbol,
    name: lead.name,
    isNative: lead.isNative,
    decimals,
    total: held
      .reduce(
        (sum, { holding }) => sum + BigInt(scaleUnits(holding.total, holding.decimals, decimals)),
        0n,
      )
      .toString(),
    lead,
    places,
  }
}

/** What a network without a holding of the token is, by how its wallet's read goes. */
const UNHELD_STATES = { loading: 'loading', error: 'failed', ready: 'none' } as const

/** The account's tokens on the networks shown, each at its first holding's place in their order. */
export function tokensOf(
  { assets, chains }: AccountHoldings,
  selected: readonly ScopedChain[],
): Token[] {
  const holdings = selected.flatMap(scopedChain =>
    (assets ?? []).flatMap(holding =>
      holding.chainId === scopedChain.chain.id ? [{ holding, scopedChain }] : [],
    ),
  )

  const placesOf = (shared: string) =>
    selected.flatMap((scopedChain): TokenPlace[] => {
      const { chain } = scopedChain
      const assetId = tokenAssetOn(chain, shared)

      if (assetId === null) return []

      const holding = holdings.find(candidate => candidate.holding.assetId === assetId)?.holding

      if (holding) return [{ state: 'held', scopedChain, assetId, holding }]

      const read = chains.find(({ chainId }) => chainId === chain.id)?.sources.onchain?.state

      return [{ state: UNHELD_STATES[read ?? 'loading'], scopedChain, assetId }]
    })

  const seen = new Set<string>()

  return holdings.flatMap(({ holding, scopedChain }) => {
    const { assetId, family } = holding
    const shared = sharedTokenOf(family, assetId)
    const id = shared ?? assetId

    if (seen.has(id)) return []
    seen.add(id)

    const token = toToken(
      id,
      shared === null ? [{ state: 'held', scopedChain, assetId, holding }] : placesOf(shared),
    )

    return token ? [token] : []
  })
}

/** The token that `assetId` is on one of its networks. */
export function tokenWith(tokens: readonly Token[], assetId: AssetId | undefined) {
  return tokens.find(({ places }) => places.some(place => place.assetId === assetId))
}

/** What a network has of the token, in the token's own base units. */
export function placeTotalOf(token: Token, { holding }: HeldPlace) {
  return scaleUnits(holding.total, holding.decimals, token.decimals)
}

/** The token on one of its networks alone, still counted in the whole token's base units. */
export function tokenAt(token: Token, place: HeldPlace): Token {
  return { ...token, lead: place.holding, places: [place], total: placeTotalOf(token, place) }
}

/** `items` from the one with the largest amount to the one with the smallest. */
export function largestFirst<T>(items: readonly T[], amountOf: (item: T) => string) {
  return items
    .map(item => ({ item, amount: BigInt(amountOf(item)) }))
    .sort((a, b) => Number(b.amount > a.amount) - Number(b.amount < a.amount))
    .map(({ item }) => item)
}

/** Read networks from the one with the most of the token to the one with the least. */
export function byAmount(token: Token, places: readonly HeldPlace[]) {
  return largestFirst(places, place => placeTotalOf(token, place))
}

/**
 * The networks the token's total is made of: those whose part is unknown first, so none is
 * overlooked, then by how much is there. One it was spent on, or never was, is not among them.
 */
export function spreadOf(token: Token): TokenPlace[] {
  return [
    ...token.places.filter(({ state }) => state === 'loading' || state === 'failed'),
    ...byAmount(
      token,
      heldPlacesOf(token).filter(
        ({ holding }) =>
          holding.total !== '0' || positionOf(holding, 'lightning')?.hasChannel === true,
      ),
    ),
  ]
}

/** The network a page of the token is about while its money is on one: that one. */
export function mainPlaceOf(token: Token): HeldPlace {
  const [most] = byAmount(token, heldPlacesOf(token))

  if (!most) throw new Error('A token is held on one network at least')

  return most
}
