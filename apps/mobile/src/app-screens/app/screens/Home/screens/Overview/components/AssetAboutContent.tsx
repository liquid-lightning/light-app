import type { ChainRecord, Holding } from '@repo/wallet-core'
import { BottomSheet, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import {
  explorerAssetUrl,
  FamilyAssetAbout,
  isListedAsset,
  shownAssetId,
} from '@/common/chain-families'
import { CopyCard } from '@/common/CopyCard'
import { DetailRow } from '@/common/DetailRow'
import { ExplorerButton } from '@/common/ExplorerButton'

type Props = {
  holding: Holding
  /** The network the asset is on. */
  chain: ChainRecord
}

/**
 * What the asset's family says about it, inside its `BottomSheet`. The family
 * speaks for assets the wallet holds; one only another source holds reads in
 * that source's precision.
 */
export function AssetAboutContent({ holding, chain }: Props) {
  const { t } = useTranslation()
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
