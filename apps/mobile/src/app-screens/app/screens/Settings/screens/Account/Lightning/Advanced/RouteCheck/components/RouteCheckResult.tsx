import type { Msat, RouteCheck } from '@repo/wallet-core'
import { Card, Chip } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { shortId } from '@/helpers/formatters'
import { UiText } from '@/ui/UiText'

type Props = {
  result: RouteCheck
  /** The amount the check asked for. */
  requested: Msat
  nativeAsset: LightningDisplayAsset
}

/** The routes found: parts, probability, fee, and every hop (light-app `CheckRouteSheet`). */
export function RouteCheckResult({ result, requested, nativeAsset }: Props) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()

  // What leaves the source per part is its first hop's amount; the fee is what exceeds the request.
  const sent = result.routes.reduce(
    (total, route) => total + BigInt(route.path[0]?.amount ?? route.amount),
    0n,
  )
  const fee = sent > BigInt(requested) ? sent - BigInt(requested) : 0n

  return (
    <View className='gap-3'>
      <View className='flex-row items-end gap-3'>
        <UiText variant='title-small' className='flex-1'>
          {t('{{count}} part found · probability {{probability}}%', {
            count: result.routes.length,
            probability: Math.round(result.probabilityPpm / 10_000),
          })}
        </UiText>
        <UiText variant='body-medium' className='text-accent'>
          {t('{{fee}} fee', {
            fee: format(fee.toString(), nativeAsset, { full: true, hideable: false }),
          })}
        </UiText>
      </View>
      {result.routes.map((route, routeIndex) => (
        <Card key={routeIndex}>
          <Card.Body className='gap-2'>
            <View className='flex-row items-center gap-2'>
              <Chip size='sm' variant='soft' color='default'>
                {t('Part {{number}}', { number: routeIndex + 1 })}
              </Chip>
              <UiText variant='body-small' className='text-muted flex-1'>
                {t('{{count}} hop · delay {{delay}}', {
                  count: route.path.length,
                  delay: route.path[0]?.delay ?? 0,
                })}
              </UiText>
              <UiText variant='body-medium'>
                {format(route.amount, nativeAsset, { hideable: false })}
              </UiText>
            </View>
            {route.path.map((hop, hopIndex) => {
              const next = route.path[hopIndex + 1]
              // A hop's fee is what it forwards less than it receives; the last hop keeps none.
              const hopFee =
                next && hop.amount !== null && next.amount !== null
                  ? (BigInt(hop.amount) - BigInt(next.amount)).toString()
                  : '0'

              return (
                <View key={hopIndex} className='flex-row items-center gap-2'>
                  <UiText variant='caption2' className='text-muted w-6'>
                    {String(hopIndex + 1)}
                  </UiText>
                  <UiText variant='body-small' className='flex-1' numberOfLines={1}>
                    {hop.shortChannelIdDir || (hop.nodeId ? shortId(hop.nodeId, 8, 7) : '—')}
                  </UiText>
                  <UiText variant='body-small' className='text-muted'>
                    {format(hopFee, nativeAsset, { full: true, hideable: false })}
                  </UiText>
                </View>
              )
            })}
          </Card.Body>
        </Card>
      ))}
    </View>
  )
}
