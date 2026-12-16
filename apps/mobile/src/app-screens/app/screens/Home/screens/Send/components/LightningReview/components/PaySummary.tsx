import type { Msat, PaymentQuote } from '@repo/wallet-core'
import type { UseQueryResult } from '@tanstack/react-query'
import { Alert, ListGroup, Skeleton } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { LightningDisplayAsset } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { priceAtRate } from '@/app-screens/app/screens/Home/msat-units'
import { DetailRow } from '@/common/DetailRow'
import { UiText } from '@/ui/UiText'

/** The tier light-app quotes, and the one the provider uses when Pay names none (`SheetHost.kt:1027`). */
export const QUOTED_TIER = 'medium'

// A swap allows this share of its amount on top as routing fees (light-app `SheetHost.kt:1024`).
const ROUTING_FEE_BUDGET_DIVISOR = 100n

export type PayWith =
  /** The provider's choice: the request's own asset, a swap as the fallback. */
  | { kind: 'automatic' }
  /** The request's own asset. */
  | { kind: 'direct' }
  /** Another asset, through the swap service. */
  | { kind: 'swap'; asset: LightningDisplayAsset }

type Props = {
  amount: Msat
  requestAsset: LightningDisplayAsset
  payWith: PayWith
  /** The price of the choice; absent when nothing is priced (a direct payment of a BOLT11). */
  quote: UseQueryResult<PaymentQuote> | null
  find: (assetId: string) => LightningDisplayAsset | undefined
}

/**
 * What paying a request with the chosen asset costs, as light-app's asset pay
 * preview shows it: the price, then what the payer spends. Whether the choice
 * can pay at all is `swapTierOf` (no tier: no price).
 */
export function PaySummary({ amount, requestAsset, payWith, quote, find }: Props) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const quoted = quote?.data
  const quotedAsset = quoted && find(quoted.fromAssetId)
  const tier = quoted?.tiers.find(candidate => candidate.name === QUOTED_TIER)

  // 1 whole requested asset in the paying asset (light-app `formatRate`); a price, never masked.
  const priceOf = (quote: PaymentQuote, from: LightningDisplayAsset) => {
    const price = format(priceAtRate(requestAsset, quote.ratePpm), from, {
      full: true,
      hideable: false,
    })

    if (BigInt(quote.feeBase) === 0n) {
      return t('1 {{symbol}} = {{price}}', { symbol: requestAsset.symbol, price })
    }

    return t('1 {{symbol}} = {{price}} + {{fee}} fee', {
      symbol: requestAsset.symbol,
      price,
      fee: format(quote.feeBase, from),
    })
  }

  return (
    <View className='gap-2'>
      <ListGroup>
        {quoted && quotedAsset && quoted.fromAssetId !== requestAsset.assetId && (
          <DetailRow label={t('Price')} value={priceOf(quoted, quotedAsset)} />
        )}
        {(() => {
          if (payWith.kind === 'direct') {
            return <DetailRow label={t('You pay')} value={format(amount, requestAsset)} />
          }

          if (payWith.kind === 'automatic') {
            return (
              <DetailRow
                label={t('You pay')}
                value={t('{{amount}} directly', { amount: format(amount, requestAsset) })}
              />
            )
          }

          if (tier && quoted?.fromAssetId === payWith.asset.assetId) {
            return (
              <DetailRow
                label={t('You pay')}
                value={t('≈ {{amount}}', { amount: format(tier.fromAmount, payWith.asset) })}
              />
            )
          }

          if (quote?.isPending) {
            return (
              <DetailRow label={t('You pay')}>
                <Skeleton
                  className='h-4 w-24 rounded-md'
                  accessibilityLabel={t('Getting price…')}
                />
              </DetailRow>
            )
          }

          return null
        })()}
      </ListGroup>

      {(() => {
        if (payWith.kind === 'automatic') {
          if (!tier || !quotedAsset || quoted?.fromAssetId === requestAsset.assetId) {
            return null
          }

          return (
            <UiText variant='body-small' className='text-muted'>
              {t("or ≈ {{amount}} via swap if you don't hold enough {{symbol}}.", {
                amount: format(tier.fromAmount, quotedAsset),
                symbol: requestAsset.symbol,
              })}
            </UiText>
          )
        }

        if (payWith.kind !== 'swap') return null

        if (tier && quoted?.fromAssetId === payWith.asset.assetId) {
          const fromAmount = BigInt(tier.fromAmount)
          const most = fromAmount + fromAmount / ROUTING_FEE_BUDGET_DIVISOR

          return (
            <UiText variant='body-small' className='text-muted'>
              {t(
                'At most {{amount}} including routing fees, swapped to {{symbol}} by the swap service.',
                { amount: format(most.toString(), payWith.asset), symbol: requestAsset.symbol },
              )}
            </UiText>
          )
        }

        if (quote?.isPending) return null

        return (
          <Alert status='danger'>
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>
                {t('No price to pay {{symbol}} with {{other}}.', {
                  symbol: requestAsset.symbol,
                  other: payWith.asset.symbol,
                })}
              </Alert.Title>
            </Alert.Content>
          </Alert>
        )
      })()}
    </View>
  )
}
