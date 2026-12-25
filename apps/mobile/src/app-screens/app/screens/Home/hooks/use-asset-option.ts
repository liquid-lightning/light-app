import { useTranslation } from 'react-i18next'

import { copiesKnownSymbol, trustOf } from '@/app-screens/app/screens/Home/asset-trust'
import type { AssetOption } from '@/app-screens/app/screens/Home/components/AssetSearchSheet'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { heldPlacesOf, type Token } from '@/app-screens/app/screens/Home/tokens'
import { assetIssuer } from '@/common/chain-families'

import { useAssetPlaces } from './use-asset-places'
import { useFormatAmount } from './use-format-amount'

/** A token as the asset list shows it, with its total and the networks it is on. */
export function useAssetOption() {
  const { t } = useTranslation()
  const { format } = useFormatAmount()
  const { placeOf, isNew } = useAssetPlaces()

  return (token: Token): AssetOption => {
    const holding = token.lead
    const held = heldPlacesOf(token)
    const withMoney = held.filter(place => place.holding.total !== '0')
    // One it was spent on is not worth naming beside one it is on.
    const places = withMoney.length > 0 ? withMoney : held
    const place = placeOf(holding)
    const isUnlisted = trustOf(holding) === 'unlisted'
    const onchain = positionOf(holding, 'onchain')

    return {
      assetId: holding.assetId,
      symbol: holding.symbol,
      name: holding.name,
      // A token anyone could have sent: who issued it says more than the name it gave itself.
      subtitle: (() => {
        if (isUnlisted) return t('Unlisted')
        if (place === 'home') return holding.name

        return (onchain && assetIssuer(onchain.asset)) ?? holding.name
      })(),
      networks: places.map(({ assetId, scopedChain: { chain } }) => ({
        id: chain.id,
        name: chain.name,
        assetId,
      })),
      amount: format(token.total, token),
      isRaw: isUnlisted,
      hasLightning: places.some(place => positionOf(place.holding, 'lightning') !== undefined),
      place,
      isNew: isNew(holding),
      copiesKnownSymbol: copiesKnownSymbol(holding),
    }
  }
}
