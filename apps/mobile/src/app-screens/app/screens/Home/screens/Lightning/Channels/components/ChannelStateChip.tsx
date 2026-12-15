import type { LightningChannel } from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

type ChipColor = NonNullable<ComponentProps<typeof Chip>['color']>

/** A channel's state as light-app's badge reads it (`ChannelsTab.kt:160`). */
export function ChannelStateChip({ channel }: { channel: LightningChannel }) {
  const { t } = useTranslation()

  const { label, color } = ((): { label: string; color: ChipColor } => {
    switch (channel.state) {
      case 'normal':
        return channel.peerConnected
          ? { label: t('Active'), color: 'success' }
          : { label: t('Offline'), color: 'danger' }
      case 'opening':
        return { label: t('Opening'), color: 'warning' }
      case 'closing':
      case 'closed':
        return { label: t('Closing'), color: 'default' }
    }
  })()

  return (
    <Chip size='sm' variant='soft' color={color}>
      {label}
    </Chip>
  )
}
