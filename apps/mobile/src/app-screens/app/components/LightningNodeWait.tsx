import type { LightningStatus } from '@repo/wallet-core'
import { Alert, Spinner } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '@/app-screens/app/hooks/use-now'

type Props = {
  status: LightningStatus
}

// light-app adds the elapsed seconds once the wait passes 3 s.
const SHOW_ELAPSED_AFTER_S = 3
const SECOND_MS = 1_000

/**
 * light-app's "please wait" pill (`AppRoot.kt:249-322`) while the node comes
 * up, as a status banner: what is happening, a hint, and how long it has
 * taken. Nothing in any other state. The caller places it.
 */
export function LightningNodeWait({ status }: Props) {
  if (status.state !== 'connecting' && status.state !== 'starting' && status.state !== 'waking') {
    return null
  }

  return <NodeWait status={status} />
}

function NodeWait({
  status,
}: {
  status: Extract<LightningStatus, { state: 'connecting' | 'starting' | 'waking' }>
}) {
  const { t } = useTranslation()
  // Connecting has no start of its own: the wait counts from when it shows.
  const [shownAt] = useState(Date.now)
  const now = useNow(SECOND_MS)
  const start = status.state === 'connecting' ? shownAt : status.since
  const seconds = Math.max(0, Math.floor((now - start) / SECOND_MS))
  const showsElapsed = seconds >= SHOW_ELAPSED_AFTER_S

  const { title, hint } = {
    connecting: {
      title: t('Connecting to server…'),
      hint: showsElapsed
        ? t('Establishing a secure connection · {{seconds}}s', { seconds })
        : t('Establishing a secure connection'),
    },
    starting: {
      title: t('Starting your node…'),
      hint: showsElapsed
        ? t('Usually takes under a minute · {{seconds}}s', { seconds })
        : t('Usually takes under a minute'),
    },
    waking: {
      title: t('Waking your node…'),
      hint: showsElapsed
        ? t('It was asleep after inactivity · {{seconds}}s', { seconds })
        : t('It was asleep after inactivity'),
    },
  }[status.state]

  return (
    <Alert status='accent' accessibilityRole='progressbar'>
      <Alert.Indicator>
        <Spinner size='sm' />
      </Alert.Indicator>
      <Alert.Content>
        <Alert.Title>{title}</Alert.Title>
        <Alert.Description>{hint}</Alert.Description>
      </Alert.Content>
    </Alert>
  )
}
