import type { LightningStatus } from '@repo/wallet-core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from './use-now'

// light-app adds the elapsed seconds once the wait passes 3 s.
const SHOW_ELAPSED_AFTER_S = 3
const SECOND_MS = 1_000

/** A node on its way up. */
export type NodeWaitStatus = Extract<
  LightningStatus,
  { state: 'connecting' | 'starting' | 'waking' }
>

export function isNodeWait(status: LightningStatus): status is NodeWaitStatus {
  return status.state === 'connecting' || status.state === 'starting' || status.state === 'waking'
}

/** What a node on its way up is doing, and a hint with how long it has taken. */
export function useNodeWait(status: NodeWaitStatus) {
  const { t } = useTranslation()
  // Connecting has no start of its own: the wait counts from when it shows.
  const [shownAt] = useState(Date.now)
  const now = useNow(SECOND_MS)
  const start = status.state === 'connecting' ? shownAt : status.since
  const seconds = Math.max(0, Math.floor((now - start) / SECOND_MS))
  const showsElapsed = seconds >= SHOW_ELAPSED_AFTER_S

  return {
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
}
