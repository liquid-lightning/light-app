import { useTranslation } from 'react-i18next'

import { formatDateDiff } from '@/helpers/formatters'
import { UiText } from '@/ui/UiText'

import { useNow } from '../hooks/use-now'

// Below this age a sync reads as "just now" rather than a count of seconds.
const JUST_NOW_MS = 45_000

type Props = {
  isSyncing: boolean
  syncedAt: number | null
}

export function SyncStatus({ isSyncing, syncedAt }: Props) {
  const { t } = useTranslation()
  const now = useNow()

  // Before the first sync finished there is nothing to report; the balance shows the sync.
  if (syncedAt === null) return null

  if (isSyncing) {
    return (
      <UiText variant='body-small' className='text-muted'>
        {t('Syncing…')}
      </UiText>
    )
  }

  return (
    <UiText variant='body-small' className='text-muted'>
      {now - syncedAt < JUST_NOW_MS
        ? t('Updated just now')
        : t('Updated {{time}}', { time: formatDateDiff(new Date(syncedAt)) })}
    </UiText>
  )
}
