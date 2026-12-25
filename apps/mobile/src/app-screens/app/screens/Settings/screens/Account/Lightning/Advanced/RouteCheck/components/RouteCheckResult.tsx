import type { RouteCheck } from '@repo/wallet-core'
import { Stack } from 'expo-router'
import { Button, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { useStepBack } from '@/app-screens/app/hooks/use-step-back'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { shortId } from '@/helpers/formatters'
import UiListGroupSectionTitle from '@/ui/UiListGroup/section-title'
import { UiText } from '@/ui/UiText'

import type { RouteDraft } from '../route-check'

type Route = RouteCheck['routes'][number]

type Props = {
  /** What the check asked for. */
  route: RouteDraft
  result: RouteCheck
  native: LightningDisplayAsset
  /** Back to the details, to try others. */
  onBack: () => void
}

/** The routes found: parts, probability, fee, and every hop (light-app `CheckRouteSheet`). */
export function RouteCheckResult({ route, result, native, onBack }: Props) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()

  useStepBack({ onBack })

  // What leaves the source per part is its first hop's amount; the fee is what exceeds the request.
  const sent = result.routes.reduce(
    (total, { amount, path }) => total + BigInt(path[0]?.amount ?? amount),
    0n,
  )
  const fee = sent > BigInt(route.amount) ? sent - BigInt(route.amount) : 0n

  return (
    <ActionPage
      actions={
        <Button size='lg' variant='tertiary' onPress={onBack}>
          {t('Change details')}
        </Button>
      }
    >
      <Stack.Screen options={{ gestureEnabled: false }} />

      <View className='gap-1.5'>
        <UiText variant='headline-small'>
          {t('{{count}} part found', { count: result.routes.length })}
        </UiText>
        <UiText variant='body-medium' className='text-muted'>
          {t('Probability {{probability}}% · {{fee}} fee', {
            fee: format(fee.toString(), native, { full: true, hideable: false }),
            probability: Math.round(result.probabilityPpm / 10_000),
          })}
        </UiText>
      </View>

      <DetailList>
        <DetailRow label={t('Destination')} value={shortId(route.destination, 8)} />
        <DetailRow
          label={t('Amount')}
          value={format(route.amount, native, { full: true, hideable: false })}
        />
      </DetailList>

      {result.routes.map((part, index) => (
        <Part key={index} number={index + 1} part={part} native={native} />
      ))}
    </ActionPage>
  )
}

/** One part of the payment, along its own path. */
function Part({
  number,
  part: { amount, path },
  native,
}: {
  number: number
  part: Route
  native: LightningDisplayAsset
}) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()

  // A hop's fee is what it forwards less than it receives; the last hop keeps none.
  const feeOf = (index: number) => {
    const received = path[index]?.amount
    const forwarded = path[index + 1]?.amount

    return received && forwarded ? (BigInt(received) - BigInt(forwarded)).toString() : '0'
  }

  return (
    <View>
      <UiListGroupSectionTitle title={t('Part {{number}}', { number })} />
      <DetailList>
        <DetailRow
          label={t('Amount')}
          value={format(amount, native, { full: true, hideable: false })}
        />
        <DetailRow
          label={t('Path')}
          value={t('{{count}} hop · delay {{delay}}', {
            count: path.length,
            delay: path[0]?.delay ?? 0,
          })}
        />
        {path.map((hop, index) => (
          <ListGroup.Item key={index}>
            <ListGroup.ItemPrefix>
              <UiText variant='body-medium' className='text-muted tabular-nums'>
                {String(index + 1)}
              </UiText>
            </ListGroup.ItemPrefix>
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle numberOfLines={1}>
                {hop.shortChannelIdDir || (hop.nodeId ? shortId(hop.nodeId, 8, 7) : '—')}
              </ListGroup.ItemTitle>
            </ListGroup.ItemContent>
            <ListGroup.ItemSuffix>
              <UiText variant='body-medium' className='text-muted'>
                {t('{{fee}} fee', {
                  fee: format(feeOf(index), native, { full: true, hideable: false }),
                })}
              </UiText>
            </ListGroup.ItemSuffix>
          </ListGroup.Item>
        ))}
      </DetailList>
    </View>
  )
}
