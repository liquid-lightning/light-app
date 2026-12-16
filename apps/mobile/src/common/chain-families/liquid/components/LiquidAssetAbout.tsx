import type { PortfolioAsset } from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { isListedLiquidAsset } from '@/common/chain-families/liquid/is-listed-liquid-asset'
import { DetailRow } from '@/common/DetailRow'

type Props = { asset: PortfolioAsset<'liquid'> }

/** What the Liquid asset registry says about an asset: whether it lists it, and its issuer. */
export function LiquidAssetAbout({ asset }: Props) {
  const { t } = useTranslation()
  const isListed = isListedLiquidAsset(asset)

  return (
    <>
      <DetailRow label={t('Registry')}>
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
      </DetailRow>
      {asset.details.issuerDomain && (
        <DetailRow label={t('Issuer')} value={asset.details.issuerDomain} />
      )}
    </>
  )
}
