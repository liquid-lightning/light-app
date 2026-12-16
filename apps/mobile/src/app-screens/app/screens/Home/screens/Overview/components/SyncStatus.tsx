import { useTranslation } from 'react-i18next'

import { useNow } from '@/app-screens/app/hooks/use-now'
import { formatDateDiff } from '@/helpers/formatters'
import { UiText } from '@/ui/UiText'

// Below this age a sync reads as "just now" rather than a count of seconds.
const JUST_NOW_MS = 45_000
// Often enough for the relative time to stay current.
const TICK_MS = 30_000

type Props = {
  /** A network's wallet sync is under way, the first one included. */
  isSyncing: boolean
  /** Each network's last sync, kept from before the unlock included; null until its first. */
  syncedAts: (number | null)[]
}

/**
 * How the wallet syncs go, from the oldest network's last sync: "Updated … · Syncing…" while one
 * runs over amounts already shown, "Syncing…" alone while none has any, else "Updated …".
 */
export function SyncStatus({ isSyncing, syncedAts }: Props) {
  const { t } = useTranslation()
  const now = useNow(TICK_MS)
  const synced = syncedAts.filter(syncedAt => syncedAt !== null)
  const syncedAt = synced.length > 0 ? Math.min(...synced) : null

  const status = (() => {
    if (syncedAt === null) return isSyncing ? t('Syncing…') : null

    const isJustNow = now - syncedAt < JUST_NOW_MS

    if (isSyncing) {
      return isJustNow
        ? t('Updated just now · Syncing…')
        : t('Updated {{time}} · Syncing…', { time: formatDateDiff(new Date(syncedAt)) })
    }

    // A network failed to sync and no sync runs: its slide says so.
    if (synced.length < syncedAts.length) return null

    return isJustNow
      ? t('Updated just now')
      : t('Updated {{time}}', { time: formatDateDiff(new Date(syncedAt)) })
  })()

  if (status === null) return null

  return (
    <UiText variant='body-small' className='text-muted'>
      {status}
    </UiText>
  )
}
