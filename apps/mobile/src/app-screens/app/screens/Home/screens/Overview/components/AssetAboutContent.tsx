import { BottomSheet, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import type { HomeAsset } from '@/app-screens/app/screens/Home/hooks/use-home-assets'
import {
  explorerAssetUrl,
  FamilyAssetAbout,
  isListedAsset,
  shownAssetId,
} from '@/common/chain-families'
import { CopyCard } from '@/common/CopyCard'
import { DetailRow } from '@/common/DetailRow'
import { ExplorerButton } from '@/common/ExplorerButton'

type Props = { asset: HomeAsset }

/**
 * What the asset's family says about it, inside its `BottomSheet`. The family
 * speaks for assets the wallet holds; one only the node holds reads in the
 * provider's precision.
 */
export function AssetAboutContent({ asset }: Props) {
  const { t } = useTranslation()
  const { onChain } = asset
  const { chain } = asset.scopedChain
  const explorerUrl = explorerAssetUrl(chain, asset.assetId)
  const assetIdText = shownAssetId(chain, asset.assetId)
  const isUnlisted = onChain !== null && !isListedAsset(onChain)

  return (
    <BottomSheet.Content>
      <BottomSheet.Header>
        <BottomSheet.Title>{asset.name}</BottomSheet.Title>
      </BottomSheet.Header>
      <BottomSheet.Body className='gap-4'>
        <ListGroup>
          {onChain && <FamilyAssetAbout asset={onChain} />}
          <DetailRow
            label={t('Decimals')}
            value={isUnlisted ? t('Unknown') : String(asset.decimals)}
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
