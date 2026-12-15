import type { LightningStatus } from '@repo/wallet-core'
import { Chip, Spinner } from 'heroui-native'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

type Props = {
  status: LightningStatus
  /** Runs the active status again; offered on `Offline`, as light-app's tap to reconnect. */
  onReconnect: () => void
}

type ChipColor = NonNullable<ComponentProps<typeof Chip>['color']>

/**
 * The node's state as light-app's header chip shows it (`MainTab.kt:236-252`):
 * running, connecting, setting up, waking, idle, or offline with a tap to
 * reconnect. Nothing while Lightning is off.
 */
export function LightningStatusChip({ status, onReconnect }: Props) {
  const { t } = useTranslation()

  if (status.state === 'off') return null

  const chips = {
    on: { label: t('Node running'), color: 'success' },
    connecting: { label: t('Connecting…'), color: 'warning' },
    starting: { label: t('Setting up node…'), color: 'warning' },
    waking: { label: t('Waking node…'), color: 'warning' },
    asleep: { label: t('Idle'), color: 'default' },
    failed: { label: t('Offline'), color: 'danger' },
  } satisfies Record<Exclude<LightningStatus['state'], 'off'>, { label: string; color: ChipColor }>
  const { label, color } = chips[status.state]
  const isComingUp =
    status.state === 'connecting' || status.state === 'starting' || status.state === 'waking'

  if (status.state === 'failed') {
    return (
      <Chip
        size='sm'
        variant='soft'
        color={color}
        accessibilityRole='button'
        accessibilityHint={t('Tap to reconnect')}
        onPress={onReconnect}
      >
        {label}
      </Chip>
    )
  }

  return (
    <Chip size='sm' variant='soft' color={color}>
      {isComingUp && <Spinner size='sm' color='warning' />}
      <Chip.Label>{label}</Chip.Label>
    </Chip>
  )
}
