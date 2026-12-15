import { isLiquidAssetMetadata, liquidExplorerAssetUrl } from '@repo/wallet-core'
import { BottomSheet, Chip, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import {
  SheetCopyCard,
  SheetDetailRow,
  SheetExplorerButton,
} from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import type { HomeAsset } from '@/app-screens/app/screens/Home/hooks/use-home-assets'
import { isListedAsset } from '@/app-screens/app/screens/Home/is-listed-asset'

type Props = { asset: HomeAsset }

/**
 * What the registry says about an asset, inside its `BottomSheet`. The
 * registry speaks for assets the wallet holds; one only the node holds reads
 * in the provider's precision.
 */
export function AssetAboutContent({ asset }: Props) {
  const { t } = useTranslation()
  const { chain } = useHome()
  const { onChain } = asset
  const explorerUrl = liquidExplorerAssetUrl(chain, asset.rawAssetId)
  const isUnlisted = onChain !== null && !isListedAsset(onChain)
  const metadata = onChain && isLiquidAssetMetadata(onChain.metadata) ? onChain.metadata : null

  return (
    <BottomSheet.Content>
      <BottomSheet.Header>
        <BottomSheet.Title>{asset.name}</BottomSheet.Title>
      </BottomSheet.Header>
      <BottomSheet.Body className='gap-4'>
        <ListGroup>
          {onChain && (
            <SheetDetailRow label={t('Registry')}>
              {!isUnlisted && (
                <Chip size='sm' color='success'>
                  {t('Verified')}
                </Chip>
              )}
              {isUnlisted && (
                <Chip size='sm' color='warning'>
                  {t('Unverified')}
                </Chip>
              )}
            </SheetDetailRow>
          )}
          {metadata?.issuerDomain && (
            <SheetDetailRow label={t('Issuer')} value={metadata.issuerDomain} />
          )}
          <SheetDetailRow
            label={t('Decimals')}
            value={isUnlisted ? t('Unknown') : String(asset.decimals)}
          />
        </ListGroup>
        <SheetCopyCard
          label={t('Asset ID')}
          value={asset.rawAssetId}
          copiedMessage={t('Asset ID copied')}
          note={
            isUnlisted ? t('No verified registry entry. The amount is in raw units.') : undefined
          }
        />
        {explorerUrl && (
          <SheetExplorerButton label={t('View asset on explorer')} url={explorerUrl} />
        )}
      </BottomSheet.Body>
    </BottomSheet.Content>
  )
}
