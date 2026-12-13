import { liquidExplorerAssetUrl, type PortfolioAsset } from '@repo/wallet-core'
import { BottomSheet, Chip, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import {
  SheetCopyCard,
  SheetDetailRow,
  SheetExplorerButton,
} from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'

type Props = {
  asset: PortfolioAsset
  isListed: boolean
  issuerDomain: string | null
}

/** What the registry says about an asset, inside its `BottomSheet`. */
export function AssetAboutContent({ asset, isListed, issuerDomain }: Props) {
  const { t } = useTranslation()
  const { chain } = useHome()
  const explorerUrl = liquidExplorerAssetUrl(chain, asset.rawAssetId)

  return (
    <BottomSheet.Content>
      <BottomSheet.Header>
        <BottomSheet.Title>{asset.name}</BottomSheet.Title>
      </BottomSheet.Header>
      <BottomSheet.Body className='gap-4'>
        <ListGroup>
          <SheetDetailRow label={t('Registry')}>
            {isListed && (
              <Chip size='sm' color='success'>
                {t('Verified')}
              </Chip>
            )}
            {!isListed && (
              <Chip size='sm' color='warning'>
                {t('Unverified')}
              </Chip>
            )}
          </SheetDetailRow>
          {issuerDomain && <SheetDetailRow label={t('Issuer')} value={issuerDomain} />}
          <SheetDetailRow
            label={t('Decimals')}
            value={isListed ? String(asset.decimals) : t('Unknown')}
          />
        </ListGroup>
        <SheetCopyCard
          label={t('Asset ID')}
          value={asset.rawAssetId}
          copiedMessage={t('Asset ID copied')}
          note={isListed ? undefined : t('No verified registry entry. The amount is in raw units.')}
        />
        {explorerUrl && (
          <SheetExplorerButton label={t('View asset on explorer')} url={explorerUrl} />
        )}
      </BottomSheet.Body>
    </BottomSheet.Content>
  )
}
