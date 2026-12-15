import type { Msat } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Button, Card, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { SheetDetailRow } from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { UiText } from '@/ui/UiText'

import { isLiveChannel } from '../channels'
import type { LightningDisplayAsset } from '../hooks/use-lightning-assets'
import type { LightningAssetBalance } from '../hooks/use-lightning-balances'
import { useMsatFormat } from '../hooks/use-msat-format'
import { msatAtRate, priceAtRate } from '../msat-units'
import { FeeBalanceRow } from './FeeBalanceRow'
import { MsatAmount } from './MsatAmount'

type Props = {
  title: string
  balance: LightningAssetBalance
  /** What prices are read in; issued assets show their value in it. */
  nativeAsset: LightningDisplayAsset
}

/**
 * One asset on the running node, as light-app's on-chain and Lightning cards
 * show it (`MainTab.kt:529-750`): what is in channels, on the node, moving,
 * and what can be sent and received, with creating an invoice, paying one, and
 * the moves between the wallet and the node. An issued asset adds its value,
 * its price and the fee balance it spends.
 */
export function LightningAssetCard({ title, balance, nativeAsset }: Props) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const { format } = useMsatFormat()
  const channels = useQuery(lightningQueries.channels(scope))
  const { asset } = balance
  const price =
    !asset.isNative && asset.price?.fromRawAssetId === nativeAsset.rawAssetId ? asset.price : null
  const hasChannel = channels.data?.open.some(
    channel => channel.rawAssetId === asset.rawAssetId && isLiveChannel(channel),
  )
  // The node holds the asset but has no channel in it: light-app's "Open SYM channel".
  const offersChannel = hasChannel === false && BigInt(balance.onNode) > 0n
  // light-app shows the native asset's confirmed, unreserved funds and an issued asset's total (`MainTab.kt:316,348`).
  const shownOnNode = asset.isNative ? balance.onNodeConfirmed : balance.onNode

  const worthOf = (msat: Msat) =>
    price && t('≈ {{amount}}', { amount: format(msatAtRate(msat, price.ratePpm), nativeAsset) })

  return (
    <Card>
      <Card.Header className='flex-row items-center justify-between gap-2'>
        <Card.Title>{title}</Card.Title>
        {price && (
          <UiText variant='caption2' className='text-muted shrink' numberOfLines={1}>
            {t('1 {{symbol}} = {{price}}', {
              symbol: asset.symbol,
              price: format(priceAtRate(asset, price.ratePpm), nativeAsset, { full: true }),
            })}
          </UiText>
        )}
      </Card.Header>
      <Card.Body className='gap-3 pt-3'>
        <View className='gap-0.5'>
          <UiText variant='caption1' className='text-muted'>
            {t('In channels')}
          </UiText>
          <MsatAmount variant='headline-small' msat={balance.inChannels} asset={asset} />
          {price && (
            <UiText variant='caption2' className='text-muted'>
              {worthOf(balance.inChannels)}
            </UiText>
          )}
        </View>
        <ListGroup>
          <SheetDetailRow label={t('On node')} value={format(shownOnNode, asset)} />
          {BigInt(balance.moving) > 0n && (
            <SheetDetailRow label={t('Opening or closing')} value={format(balance.moving, asset)} />
          )}
          <SheetDetailRow label={t('Can send')} value={format(balance.canSend, asset)} />
          <SheetDetailRow label={t('Can receive')} value={format(balance.canReceive, asset)} />
        </ListGroup>
        <View className='flex-row gap-3'>
          <Link
            href={{
              pathname: '/receive',
              params: { rail: 'lightning', asset: asset.rawAssetId },
            }}
            asChild
          >
            <Button variant='primary' className='flex-1'>
              <Button.Label>{t('Create invoice')}</Button.Label>
            </Button>
          </Link>
          {/* light-app's Pay preselects nothing (`MainTab.kt:332,399`). */}
          <Link href='/send' asChild>
            <Button variant='secondary' className='flex-1'>
              <Button.Label>{t('Pay invoice')}</Button.Label>
            </Button>
          </Link>
        </View>
        {!asset.isNative && <FeeBalanceRow purpose={offersChannel ? 'channel' : 'send'} />}
        {offersChannel && (
          <Link
            href={{ pathname: '/lightning/open-channel', params: { asset: asset.rawAssetId } }}
            asChild
          >
            <Button variant='outline'>
              <Button.Label>{t('Open {{symbol}} channel', { symbol: asset.symbol })}</Button.Label>
            </Button>
          </Link>
        )}
      </Card.Body>
      <Card.Footer className='flex-row gap-3 pt-3'>
        <Link href={{ pathname: '/lightning/top-up', params: { asset: asset.rawAssetId } }} asChild>
          <Button variant='secondary' className='flex-1'>
            <Button.Label>{t('Top up')}</Button.Label>
          </Button>
        </Link>
        <Link
          href={{ pathname: '/lightning/withdraw', params: { asset: asset.rawAssetId } }}
          asChild
        >
          <Button variant='secondary' className='flex-1'>
            <Button.Label>{t('Withdraw')}</Button.Label>
          </Button>
        </Link>
      </Card.Footer>
    </Card>
  )
}
