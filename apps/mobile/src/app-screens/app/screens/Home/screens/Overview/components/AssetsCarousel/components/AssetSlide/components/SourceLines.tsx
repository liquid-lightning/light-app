import type { Holding, HoldingSource } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { SkeletonGroup } from 'heroui-native'
import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { LightningCustodyLabel } from '@/app-screens/app/components/LightningCustodyLabel'
import { type HoldingPositionOf, positionOf } from '@/app-screens/app/screens/Home/holdings'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { priceAtRate } from '@/app-screens/app/screens/Home/msat-units'
import { useFormatAmount } from '@/app-screens/app/screens/Home/screens/Overview/components/AssetsCarousel/components/AssetSlide/hooks/use-format-amount'
import { UiText } from '@/ui/UiText'

/** Where a source's read of the holding's network is. */
type SourceState = 'loading' | 'error' | 'ready'

type LinesProps<S extends HoldingSource> = {
  holding: Holding
  /** Undefined when the source holds none of the asset, or does not serve its network. */
  position: HoldingPositionOf<S> | undefined
  state: SourceState
}

function stateOf(holding: Holding, source: HoldingSource): SourceState {
  if (holding.pending.includes(source)) return 'loading'
  if (holding.failed.includes(source)) return 'error'

  return 'ready'
}

/** One source's lines in a slide's breakdown of where the holding's money is. */
export function SourceLines<S extends HoldingSource>({
  source,
  holding,
}: {
  source: S
  holding: Holding
}) {
  const Lines: ComponentType<LinesProps<S>> = SOURCE_LINES[source]

  return (
    <Lines
      holding={holding}
      position={positionOf(holding, source)}
      state={stateOf(holding, source)}
    />
  )
}

/** The wallet's own funds: always a line, since the breakdown adds up to the total. */
function OnchainLines({ holding, position, state }: LinesProps<'onchain'>) {
  const { t } = useTranslation()
  const formatAmount = useFormatAmount()

  if (state === 'loading') {
    return (
      <SkeletonGroup accessibilityLabel={t('Syncing…')}>
        <SkeletonGroup.Item className='h-4 rounded-md' />
      </SkeletonGroup>
    )
  }

  // A failure with data keeps the data: this network has none yet.
  if (state === 'error') {
    return (
      <UiText variant='body-small' className='text-muted'>
        {t("Couldn't sync. Retrying…")}
      </UiText>
    )
  }

  return (
    <AmountLine
      label={t('On-chain')}
      value={t('{{amount}} {{symbol}}', {
        amount: formatAmount(position?.amount ?? '0', holding.decimals),
        symbol: holding.symbol,
      })}
    />
  )
}

/**
 * What the node holds of the asset, apart as light-app's two cards
 * (`MainTab.kt:319-338`): our side of its channels and its confirmed on-chain
 * funds; then what it can send and receive, an issued asset's worth in the
 * native asset when the provider prices it (`MainTab.kt:345-372`), and who
 * holds the keys.
 */
function LightningLines({ holding, position, state }: LinesProps<'lightning'>) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const native = useQuery({
    ...walletQueries.holdings(useWalletSelection()),
    select: holdings =>
      holdings.assets?.find(
        candidate => candidate.chainId === holding.chainId && candidate.isNative,
      ),
  }).data

  if (state === 'loading') {
    return (
      <SkeletonGroup className='gap-1' accessibilityLabel={t('Loading your Lightning balances')}>
        <SkeletonGroup.Item className='h-4 rounded-md' />
        <SkeletonGroup.Item className='h-4 rounded-md' />
        <SkeletonGroup.Item className='h-4 w-2/3 rounded-md' />
      </SkeletonGroup>
    )
  }

  if (state === 'error') {
    return (
      <UiText variant='body-small' className='text-muted'>
        {t("Couldn't load your Lightning balances.")}
      </UiText>
    )
  }

  if (!position) return null

  const { amounts, custody, price } = position
  const asset = { isNative: holding.isNative, precision: holding.decimals, symbol: holding.symbol }
  // What the node holds beyond these two lines (moving, or on-chain and unconfirmed), so the
  // lines add up to the slide's total.
  const confirming =
    BigInt(amounts.moving) + BigInt(amounts.onNode) - BigInt(amounts.onNodeConfirmed)
  const nativeAsset = native && {
    isNative: true,
    precision: native.decimals,
    symbol: native.symbol,
  }

  return (
    <>
      <AmountLine label={t('In channels')} value={format(amounts.inChannels, asset)} />
      <AmountLine
        label={t('Node on-chain, confirmed')}
        value={
          confirming === 0n
            ? format(amounts.onNodeConfirmed, asset)
            : t('{{amount}} · {{confirming}} confirming', {
                amount: format(amounts.onNodeConfirmed, asset),
                confirming: format(confirming.toString(), asset),
              })
        }
      />
      <UiText variant='body-small' className='text-muted' numberOfLines={1}>
        {t('Can send {{send}} · Can receive {{receive}}', {
          send: format(amounts.canSend, asset),
          receive: format(amounts.canReceive, asset),
        })}
      </UiText>
      {/* A reference value: a swap adds the provider's margin and fees on top. */}
      {price && nativeAsset && (
        <UiText variant='body-small' className='text-muted' numberOfLines={1}>
          {t('≈ {{worth}} · 1 {{symbol}} = {{price}}', {
            worth: format(price.worth, nativeAsset),
            symbol: holding.symbol,
            price: format(priceAtRate(asset, price.ratePpm), nativeAsset, {
              full: true,
              hideable: false,
            }),
          })}
        </UiText>
      )}
      <LightningCustodyLabel custody={custody} />
    </>
  )
}

/**
 * Each source's lines, typed over every source: one added to the core fails to
 * compile here until it has its lines.
 */
const SOURCE_LINES: { [S in HoldingSource]: ComponentType<LinesProps<S>> } = {
  onchain: OnchainLines,
  lightning: LightningLines,
}

function AmountLine({ label, value }: { label: string; value: string }) {
  return (
    <View className='flex-row items-baseline justify-between gap-2'>
      <UiText variant='body-small' className='text-muted'>
        {label}
      </UiText>
      <UiText variant='body-small' numberOfLines={1} className='shrink'>
        {value}
      </UiText>
    </View>
  )
}
