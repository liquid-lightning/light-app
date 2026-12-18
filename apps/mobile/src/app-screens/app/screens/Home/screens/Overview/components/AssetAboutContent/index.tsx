import type { Holding } from '@repo/wallet-core'
import { BottomSheet, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import type { ScopedChain } from '@/api/modules/wallet'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { hasLightningPart } from '@/app-screens/app/screens/Home/screens/Overview/asset-lightning'
import {
  explorerAssetUrl,
  FamilyAssetAbout,
  isListedAsset,
  shownAssetId,
} from '@/common/chain-families'
import { CopyCard } from '@/common/CopyCard'
import { DetailRow } from '@/common/DetailRow'
import { ExplorerButton } from '@/common/ExplorerButton'

import { LightningSection } from './components/LightningSection'

type Props = {
  holding: Holding
  /** The network the asset is on, with the account. */
  scopedChain: ScopedChain
  /** Closes the sheet; it resolves once the sheet is gone. */
  onLeave: () => Promise<void>
}

/**
 * The asset inside its `BottomSheet`: its Lightning first, once Lightning is on
 * for the network and the node takes part in the asset, then what the asset's
 * family says about it. The family speaks for assets the wallet holds; one only
 * another source holds reads in that source's precision.
 */
export function AssetAboutContent({ holding, scopedChain, onLeave }: Props) {
  const { t } = useTranslation()
  const { chain } = scopedChain
  const isLightningOn = useLightning(scopedChain.scope).isEnabled
  const onchain = positionOf(holding, 'onchain')
  const explorerUrl = explorerAssetUrl(chain, holding.assetId)
  const assetIdText = shownAssetId(chain, holding.assetId)
  const isUnlisted = onchain !== undefined && !isListedAsset(onchain.asset)

  return (
    <BottomSheet.Content>
      <BottomSheet.Header>
        <BottomSheet.Title>{holding.name}</BottomSheet.Title>
      </BottomSheet.Header>
      <BottomSheet.Body className='gap-4'>
        {isLightningOn && hasLightningPart(holding) && (
          <LightningSection scopedChain={scopedChain} holding={holding} onLeave={onLeave} />
        )}
        <ListGroup>
          {onchain && <FamilyAssetAbout asset={onchain.asset} />}
          <DetailRow
            label={t('Decimals')}
            value={isUnlisted ? t('Unknown') : String(holding.decimals)}
          />
        </ListGroup>
        {assetIdText !== null && (
          <CopyCard
            label={t('Asset ID')}
            value={assetIdText}
            copiedMessage={t('Asset ID copied')}
            note={
              isUnlisted ? t('No verified registry entry. The amount is in raw units.') : undefined
            }
          />
        )}
        {explorerUrl && <ExplorerButton label={t('View asset on explorer')} url={explorerUrl} />}
      </BottomSheet.Body>
    </BottomSheet.Content>
  )
}
