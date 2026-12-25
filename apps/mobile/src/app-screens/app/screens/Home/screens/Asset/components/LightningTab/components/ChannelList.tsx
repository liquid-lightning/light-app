import type { Holding } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { Button, ListGroup, Separator, Spinner } from 'heroui-native'
import { PlusIcon } from 'lucide-react-native'
import { type ComponentProps, Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { ChannelStateChip } from '@/app-screens/app/screens/Home/components/ChannelStateChip'
import type { PlaceLightning } from '@/app-screens/app/screens/Home/components/LightningStates'
import type { ChannelRow } from '@/app-screens/app/screens/Home/hooks/use-channel-rows'
import { phaseOf } from '@/app-screens/app/screens/Home/hooks/use-lightning-state'
import { useOperationText } from '@/app-screens/app/screens/Home/hooks/use-operation-text'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { cn } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import UiListGroupSectionTitle from '@/ui/UiListGroup/section-title'
import { UiText } from '@/ui/UiText'

import { OpenChannel } from './OpenChannel'

type Props = {
  /** Each network with the token's channels there; one channel at least among them. */
  states: readonly PlaceLightning[]
  /** Names each channel's network, where the token has several. */
  namesNetwork: boolean
} & Pick<ComponentProps<typeof OpenChannel>, 'token' | 'onTurnOnLightning'>

/**
 * The token's channels, each network's in the order they opened, each to its page, and the way to
 * open another. Those of a node that does not answer are the last known, dimmed.
 */
export function ChannelList({ states, namesNetwork, token, onTurnOnLightning }: Props) {
  const { t } = useTranslation()
  const isAnyRunning = states.some(({ isRunning }) => isRunning)
  const rows = states.flatMap(({ place, channels, isRunning }) =>
    (channels.rows ?? []).map(row => ({ row, place, isRunning })),
  )

  return (
    <View
      className={isAnyRunning ? undefined : 'opacity-50'}
      pointerEvents={isAnyRunning ? 'auto' : 'none'}
    >
      <UiListGroupSectionTitle
        title={t('Channels')}
        action={
          <OpenChannel token={token} onTurnOnLightning={onTurnOnLightning}>
            <Button variant='ghost' size='sm' isDisabled={!isAnyRunning}>
              <UiLucideIcon as={PlusIcon} size={16} className='text-accent' />
              <Button.Label className='text-accent'>{t('Open a channel')}</Button.Label>
            </Button>
          </OpenChannel>
        }
      />
      <ListGroup>
        {rows.map(({ row, place, isRunning }, index) => (
          <Fragment key={`${place.assetId}:${row.id}`}>
            {index > 0 && <Separator />}
            <Link
              href={{
                pathname: '/lightning/[chainId]/channel/[channelId]',
                params: { chainId: place.scopedChain.chain.id, channelId: row.id },
              }}
              asChild
            >
              <UiListGroupPressableItem
                isDisabled={!isRunning}
                // With no node answering the whole list is dimmed.
                itemClassName={cn(isAnyRunning && !isRunning && 'opacity-50')}
              >
                <ListGroup.ItemContent className='gap-1'>
                  <View className='flex-row items-center gap-2'>
                    <ListGroup.ItemTitle>
                      {t('Channel {{number}}', { number: row.number })}
                    </ListGroup.ItemTitle>
                    <ChannelStateChip channel={row.channel} operation={row.operation} />
                  </View>
                  <RowState
                    row={row}
                    holding={place.holding}
                    network={namesNetwork ? place.scopedChain.chain.name : undefined}
                  />
                </ListGroup.ItemContent>
                <ListGroup.ItemSuffix />
              </UiListGroupPressableItem>
            </Link>
          </Fragment>
        ))}
      </ListGroup>
    </View>
  )
}

/** A channel in one line: its figures, how far its operation is, or why it waits. */
function RowState({
  row,
  holding,
  network,
}: {
  row: ChannelRow
  holding: Holding
  network: string | undefined
}) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const text = useOperationText()
  const { channel, operation } = row
  const phase = phaseOf(row)
  const amountOf = (msat: string) =>
    format(
      msat,
      { isNative: holding.isNative, precision: holding.decimals, symbol: holding.symbol },
      { bare: true },
    )
  const amount = amountOf(operation?.amount ?? channel?.ours ?? '0')
  const isMoving = phase === 'opening' || phase === 'closing'

  const line = (() => {
    switch (phase) {
      case 'active':
        return t('Can send {{send}} · can receive {{receive}}', {
          send: amountOf(channel?.spendable ?? '0'),
          receive: amountOf(channel?.receivable ?? '0'),
        })
      case 'offline':
        return t("Can't send or receive right now")
      case 'stopped': {
        const failed = operation?.steps.find(({ status }) => status === 'failed')

        return failed ? text.failure(failed.kind) : t('The last step failed.')
      }
      case 'opening':
      case 'closing':
        if (operation) return text.progress(operation, amount)

        return t('{{amount}} · waiting for confirmation', { amount })
    }
  })()

  return (
    <View className='flex-row items-center gap-1.5'>
      {isMoving && <Spinner size='sm' className='size-3.5' />}
      <UiText variant='body-small' className='text-muted shrink' numberOfLines={1}>
        {network === undefined ? line : t('{{network}} · {{line}}', { line, network })}
      </UiText>
    </View>
  )
}
