import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { byAmount, heldPlacesOf, type Token } from '@/app-screens/app/screens/Home/tokens'

/** The networks the token can be sent on, from the one with the most of it. */
export function sendPlacesOf(token: Token) {
  const held = byAmount(token, heldPlacesOf(token))
  const withMoney = held.filter(
    ({ holding }) => holding.total !== '0' || positionOf(holding, 'lightning')?.hasChannel === true,
  )

  return withMoney.length > 0 ? withMoney : held.slice(0, 1)
}

/** The token's asset when it can be sent on one network only; undefined with a choice to make. */
export function onlyAssetOf(token: Token) {
  const [first, ...others] = sendPlacesOf(token)

  return others.length === 0 ? first?.assetId : undefined
}
