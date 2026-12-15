import { isLiquidAssetMetadata, type PortfolioAsset } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link, Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { BottomSheet, type BottomSheetRef, Button } from 'heroui-native'
import { InfoIcon } from 'lucide-react-native'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { ActivityList } from '@/app-screens/app/screens/Home/components/ActivityList'
import { BalanceHeadline } from '@/app-screens/app/screens/Home/components/BalanceHeadline'
import { SheetCopyCard } from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PortfolioPlaceholder } from '@/app-screens/app/screens/Home/components/PortfolioPlaceholder'
import { isListedAsset } from '@/app-screens/app/screens/Home/is-listed-asset'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { AssetAboutContent } from './components/AssetAboutContent'
import { LightningSection } from './components/LightningSection'

/** One asset of the portfolio: its balance, identity and activity. */
export default function Asset() {
  const { t } = useTranslation()
  const { assetId } = useLocalSearchParams<'/asset/[assetId]'>()
  const { scope } = useHome()
  const portfolio = useQuery(walletQueries.portfolio(scope))
  const assets = portfolio.data?.data?.assets

  // Until a sync produced data there is no asset to show, only how the sync goes.
  if (!assets) {
    return (
      <View className='bg-background flex-1 justify-center'>
        <PortfolioPlaceholder portfolio={portfolio} emptyText={t('No assets yet')} />
      </View>
    )
  }

  const asset = assets.find(candidate => candidate.rawAssetId === assetId)

  if (!asset) return <Redirect href='/' />

  return <AssetView asset={asset} />
}

function AssetView({ asset }: { asset: PortfolioAsset }) {
  const { t } = useTranslation()
  const aboutRef = useRef<BottomSheetRef>(null)

  const metadata = isLiquidAssetMetadata(asset.metadata) ? asset.metadata : null
  const isListed = isListedAsset(asset)
  const unlistedNote = t('No verified registry entry. The amount is in raw units.')

  return (
    <>
      <Stack.Screen
        options={{
          title: asset.name,
          headerRight: () => (
            <Button
              variant='ghost'
              size='sm'
              isIconOnly
              accessibilityLabel={t('Asset details')}
              onPress={() => void aboutRef.current?.present()}
            >
              <UiLucideIcon as={InfoIcon} size={20} className='text-foreground' />
            </Button>
          ),
        }}
      />
      <ActivityList
        rawAssetId={asset.rawAssetId}
        emptyDescription={t('Transactions with this asset show here.')}
        header={
          <View className='gap-4 pt-4'>
            <BalanceHeadline
              label={t('Balance')}
              amountSats={asset.amountSats}
              decimals={asset.decimals}
            />
            <View className='flex-row gap-3'>
              <Link href='/receive' asChild>
                <Button variant='secondary' className='flex-1'>
                  <Button.Label>{t('Receive')}</Button.Label>
                </Button>
              </Link>
              <Link href={{ pathname: '/send', params: { asset: asset.rawAssetId } }} asChild>
                <Button variant='secondary' className='flex-1'>
                  <Button.Label>{t('Send')}</Button.Label>
                </Button>
              </Link>
            </View>
            <LightningSection rawAssetId={asset.rawAssetId} />
            <SheetCopyCard
              label={t('Asset ID')}
              value={asset.rawAssetId}
              copiedMessage={t('Asset ID copied')}
              note={isListed ? undefined : unlistedNote}
            />
            <UiText variant='title-medium' className='pt-2'>
              {t('Activity')}
            </UiText>
          </View>
        }
      />
      <BottomSheet ref={aboutRef}>
        <AssetAboutContent
          asset={asset}
          isListed={isListed}
          issuerDomain={metadata?.issuerDomain ?? null}
        />
      </BottomSheet>
    </>
  )
}
