import type { PortfolioAsset, PortfolioSnapshot } from '@repo/wallet-core'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Chip, ListGroup, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { hiddenAmountsStore } from '@/app-screens/app/screens/Home/hidden-amounts'
import { useFormatAmount } from '@/app-screens/app/screens/Home/hooks/use-format-amount'
import { isListedAsset } from '@/app-screens/app/screens/Home/is-listed-asset'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'
import { UiText } from '@/ui/UiText'

type Props = { portfolio: UseQueryResult<PortfolioSnapshot> }

export function TokenList({ portfolio }: Props) {
  const { t } = useTranslation()
  const { scope } = useHome()
  // Only transfers sent from this app mark a token, as in the extension.
  const pendingTransfers = useQuery(walletQueries.pendingTransfers(scope))
  const pendingAssetIds = new Set(
    (pendingTransfers.data ?? []).map(transfer => transfer.rawAssetId),
  )

  return (
    <View className='gap-3'>
      <UiText variant='title-medium'>{t('Tokens')}</UiText>
      {(() => {
        // The balance above already tells how the sync goes; no data reads as no tokens.
        const assets = portfolio.data?.data?.assets

        if (!assets?.length) {
          return (
            <UiEmpty>
              <UiEmptyHeader>
                <UiEmptyTitle>{t('No tokens yet')}</UiEmptyTitle>
                <UiEmptyDescription>
                  {t('Tokens you receive on this network show here.')}
                </UiEmptyDescription>
              </UiEmptyHeader>
            </UiEmpty>
          )
        }

        return (
          <ListGroup>
            {assets.map((asset, index) => (
              <Fragment key={asset.rawAssetId}>
                {index > 0 && <Separator />}
                <TokenRow asset={asset} isPending={pendingAssetIds.has(asset.rawAssetId)} />
              </Fragment>
            ))}
          </ListGroup>
        )
      })()}
    </View>
  )
}

function TokenRow({ asset, isPending }: { asset: PortfolioAsset; isPending: boolean }) {
  const { t } = useTranslation()
  const formatAmount = useFormatAmount()
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const isKnown = isListedAsset(asset)

  return (
    <Link href={{ pathname: '/asset/[assetId]', params: { assetId: asset.rawAssetId } }} asChild>
      <ListGroup.Item>
        <ListGroup.ItemPrefix>
          <UiAvatarInitial size='sm' name={asset.symbol} />
        </ListGroup.ItemPrefix>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle numberOfLines={1}>{asset.symbol}</ListGroup.ItemTitle>
          <ListGroup.ItemDescription numberOfLines={1}>
            {isKnown ? asset.name : t('{{name}}, raw units', { name: asset.name })}
          </ListGroup.ItemDescription>
        </ListGroup.ItemContent>
        <ListGroup.ItemSuffix>
          <View className='items-end gap-1'>
            <UiText
              variant='body-medium'
              accessibilityLabel={isHidden ? t('Amount hidden') : undefined}
            >
              {formatAmount(asset.amountSats, asset.decimals)}
            </UiText>
            {isPending && (
              <Chip size='sm' color='warning'>
                {t('Pending')}
              </Chip>
            )}
          </View>
        </ListGroup.ItemSuffix>
      </ListGroup.Item>
    </Link>
  )
}
