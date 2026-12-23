import type { ChainRecord, Holding } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import { copiesKnownSymbol, trustOf } from '@/app-screens/app/screens/Home/asset-trust'
import type { AssetOption } from '@/app-screens/app/screens/Home/components/AssetSearchSheet'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { assetIssuer } from '@/common/chain-families'

import { useAssetPlaces } from './use-asset-places'
import { useFormatAmount } from './use-format-amount'

/** A holding on its network as the asset list shows it, with its total. */
export function useAssetOption() {
  const { t } = useTranslation()
  const { format } = useFormatAmount()
  const { placeOf, isNew } = useAssetPlaces()

  return (holding: Holding, network: ChainRecord): AssetOption => {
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
      network,
      amount: format(holding.total, holding),
      isRaw: isUnlisted,
      hasLightning: positionOf(holding, 'lightning') !== undefined,
      place,
      isNew: isNew(holding),
      copiesKnownSymbol: copiesKnownSymbol(holding),
    }
  }
}
