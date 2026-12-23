import type { ChainRecord, Holding } from '@repo/wallet-core'
import { Alert } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { copiesKnownSymbol, trustOf } from '@/app-screens/app/screens/Home/asset-trust'
import { familyUi, shownAssetId } from '@/common/chain-families'

import { AssetIdWell } from './AssetIdWell'

/** What to know before using a token nothing the app knows vouches for; nothing for the others. */
export function TrustNotice({ chain, holding }: { chain: ChainRecord; holding: Holding }) {
  const { t } = useTranslation()
  const assetIdText = shownAssetId(chain, holding.assetId)

  return (
    <>
      {copiesKnownSymbol(holding) && (
        <Alert status='warning'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{t('Same ticker, different asset')}</Alert.Title>
            <Alert.Description>
              {t("This isn't the {{symbol}} you may know: it has another asset ID.", {
                symbol: holding.symbol,
              })}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}
      {trustOf(holding) === 'unlisted' && (
        <>
          <Alert>
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>
                {t('Not in the {{family}} registry', { family: familyUi(chain.family).name })}
              </Alert.Title>
              <Alert.Description>
                {t('Its name and decimals are unknown, so the amount is in raw units.')}
              </Alert.Description>
            </Alert.Content>
          </Alert>
          {assetIdText !== null && <AssetIdWell assetId={assetIdText} />}
        </>
      )}
    </>
  )
}
