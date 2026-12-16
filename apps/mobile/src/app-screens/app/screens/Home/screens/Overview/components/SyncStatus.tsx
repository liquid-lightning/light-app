import { useTranslation } from 'react-i18next'

import { useNow } from '@/app-screens/app/hooks/use-now'
import { formatDateDiff } from '@/helpers/formatters'
import { UiText } from '@/ui/UiText'

// Below this age a sync reads as "just now" rather than a count of seconds.
const JUST_NOW_MS = 45_000
// Often enough for the relative time to stay current.
const TICK_MS = 30_000

type Props = {
  isSyncing: boolean
  syncedAt: number | null
}

export function SyncStatus({ isSyncing, syncedAt }: Props) {
  const { t } = useTranslation()
  const now = useNow(TICK_MS)

  // Before the first sync finished there is nothing to report; the balance shows the sync.
  if (syncedAt === null) return null

  if (isSyncing) {
    return (
      <UiText variant='body-small' className='text-muted'>
        {t('Syncing…')}
      </UiText>
    )
  }

  const updated = (() => {
    if (now - syncedAt < JUST_NOW_MS) return t('Updated just now')

    return t('Updated {{time}}', { time: formatDateDiff(new Date(syncedAt)) })
  })()

  return (
    <UiText variant='body-small' className='text-muted'>
      {updated}
    </UiText>
  )
}
