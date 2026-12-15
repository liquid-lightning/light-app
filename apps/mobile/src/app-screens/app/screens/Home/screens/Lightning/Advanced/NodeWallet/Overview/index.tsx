import { Link } from 'expo-router'
import { Button, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { MsatAmount } from '@/app-screens/app/screens/Home/lightning/components/MsatAmount'
import { useLightningBalances } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-balances'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import {
  RegionFailed,
  RegionLoading,
  SkeletonButton,
  SkeletonList,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/RegionStates'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiText } from '@/ui/UiText'

/** The node's own on-chain wallets, one asset at a time: what it holds, receive and send. */
export default function NodeWallet() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Node wallet')}>
      <NodeWalletView />
    </LightningScreen>
  )
}

function NodeWalletView() {
  const { t } = useTranslation()
  const { scope } = useHome()
  const balances = useLightningBalances(scope, true)
  const { rows, native } = balances

  return (
    <PageFrame onRefresh={balances.refetch}>
      {native && (
        <UiText variant='body-medium' className='text-muted'>
          {t(
            'On-chain funds on the node: {{symbol}} in its Lightning wallet, issued assets in its asset wallet. They pay for channels and fees, and can be sent to any address.',
            { symbol: native.symbol },
          )}
        </UiText>
      )}
      {(() => {
        if (!rows) {
          if (balances.isError) {
            return (
              <RegionFailed
                title={t("Couldn't load the node wallet")}
                description={t('Something went wrong while reading the node. Try again.')}
                onRetry={() => void balances.refetch()}
              />
            )
          }

          return (
            <RegionLoading label={t('Loading the node wallet')}>
              {/* The native asset and one issued asset, each with its two actions. */}
              {[0, 1].map(index => (
                <View key={index} className='gap-3'>
                  <SkeletonList rows={1} hasPrefix hasDescription />
                  <View className='flex-row gap-3'>
                    <SkeletonButton className='flex-1' />
                    <SkeletonButton className='flex-1' />
                  </View>
                </View>
              ))}
            </RegionLoading>
          )
        }

        // The native asset first, then the assets in the provider's order.
        return rows.map(({ asset, onNode }) => (
          <View key={asset.rawAssetId} className='gap-3'>
            <ListGroup>
              <ListGroup.Item>
                <ListGroup.ItemPrefix>
                  <UiAvatarInitial size='sm' name={asset.symbol} />
                </ListGroup.ItemPrefix>
                <ListGroup.ItemContent>
                  <ListGroup.ItemTitle numberOfLines={1}>{asset.symbol}</ListGroup.ItemTitle>
                  <ListGroup.ItemDescription numberOfLines={1}>
                    {asset.isNative ? t('Lightning wallet') : t('Asset wallet')}
                  </ListGroup.ItemDescription>
                </ListGroup.ItemContent>
                <ListGroup.ItemSuffix>
                  <MsatAmount msat={onNode} asset={asset} variant='body-medium' />
                </ListGroup.ItemSuffix>
              </ListGroup.Item>
            </ListGroup>
            <View className='flex-row gap-3'>
              <Link
                href={{
                  pathname: '/lightning/advanced/node-wallet/receive',
                  params: { assetId: asset.rawAssetId },
                }}
                asChild
              >
                <Button variant='secondary' className='flex-1'>
                  <Button.Label>{t('Receive')}</Button.Label>
                </Button>
              </Link>
              <Link
                href={{
                  pathname: '/lightning/advanced/node-wallet/send',
                  params: { assetId: asset.rawAssetId },
                }}
                asChild
              >
                <Button variant='secondary' className='flex-1'>
                  <Button.Label>{t('Send')}</Button.Label>
                </Button>
              </Link>
            </View>
          </View>
        ))
      })()}
    </PageFrame>
  )
}
