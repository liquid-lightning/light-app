import type { LightningChannel, LightningOperation } from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

type ChipColor = NonNullable<ComponentProps<typeof Chip>['color']>

type Props = {
  /** Null until the node lists the channel. */
  channel: LightningChannel | null
  /** The channel's opening or closing while it is under way or stopped. */
  operation?: LightningOperation | null
}

/** A channel's state in a word: its operation's while one moves it, else the node's. */
export function ChannelStateChip({ channel, operation = null }: Props) {
  const { t } = useTranslation()

  const { label, color } = ((): { label: string; color: ChipColor } => {
    if (operation?.status === 'stopped') return { label: t('Stopped'), color: 'danger' }
    if (operation?.status === 'running' && operation.kind === 'close-channel') {
      return { label: t('Closing'), color: 'default' }
    }

    switch (channel?.state) {
      case 'normal':
        return channel.peerConnected
          ? { label: t('Active'), color: 'accent' }
          : { label: t('Peer offline'), color: 'danger' }
      case 'closing':
        return { label: t('Closing'), color: 'default' }
      case 'closed':
        return { label: t('Closed'), color: 'default' }
      case 'opening':
        return { label: t('Opening'), color: 'warning' }
      case undefined:
        if (operation?.status === 'done') return { label: t('Closed'), color: 'default' }

        return { label: t('Opening'), color: 'warning' }
    }
  })()

  return (
    <Chip size='sm' variant='soft' color={color}>
      {label}
    </Chip>
  )
}
