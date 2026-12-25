import { TriangleAlertIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useNow } from '@/app-screens/app/hooks/use-now'
import { formatDateDiff } from '@/helpers/formatters'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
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
  /** The networks whose last sync failed; the wallet keeps retrying them. */
  failedNames: string[]
  /** The networks not read since they were added: the amounts lack their part. */
  unreadNames: string[]
}

/**
 * How the wallet syncs go, from the oldest network's last sync: "Updated … · Syncing…" while one
 * runs over amounts already shown, "Syncing…" alone while none has any, else "Updated …". A
 * failed network's name comes before any of these: its amounts may be behind; then that of one
 * not read yet, while others are.
 */
export function SyncStatus({ isSyncing, syncedAts, failedNames, unreadNames }: Props) {
  const { t } = useTranslation()
  const now = useNow(TICK_MS)
  const synced = syncedAts.filter(syncedAt => syncedAt !== null)
  const syncedAt = synced.length > 0 ? Math.min(...synced) : null

  const status = (() => {
    if (failedNames.length > 0) {
      return t("Couldn't sync {{network}}. Retrying…", { network: failedNames.join(', ') })
    }

    if (syncedAt === null) return isSyncing ? t('Syncing…') : null

    if (unreadNames.length > 0) {
      return t('Syncing {{network}}…', { network: unreadNames.join(', ') })
    }

    const isJustNow = now - syncedAt < JUST_NOW_MS

    if (isSyncing) {
      return isJustNow
        ? t('Updated just now · Syncing…')
        : t('Updated {{time}} · Syncing…', { time: formatDateDiff(new Date(syncedAt)) })
    }

    return isJustNow
      ? t('Updated just now')
      : t('Updated {{time}}', { time: formatDateDiff(new Date(syncedAt)) })
  })()

  if (status === null) return null

  return (
    <View className='shrink flex-row items-center gap-1.5'>
      {failedNames.length > 0 && (
        <UiLucideIcon as={TriangleAlertIcon} size={14} className='text-warning' />
      )}
      <UiText variant='body-small' className='text-muted shrink' numberOfLines={1}>
        {status}
      </UiText>
    </View>
  )
}
