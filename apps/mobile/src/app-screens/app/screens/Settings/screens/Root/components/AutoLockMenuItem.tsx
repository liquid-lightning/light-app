import type { AutoLockMinutes } from '@repo/wallet-core'
import { TimerIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import type { TranslationKey } from '@/core/localization/resources'
import { walletSessionStore } from '@/store/modules/wallet-session'
import UiSelectListItem from '@/ui/UiSelect/list-item'

// `label` holds the source key, not a translated string: this constant is
// evaluated once at module scope, so translating here would freeze the copy at
// whatever locale was active on first import.
const AUTO_LOCK_OPTIONS = [
  { minutes: 5, label: '5 mins' },
  { minutes: 15, label: '15 mins' },
  { minutes: 30, label: '30 mins' },
  { minutes: 60, label: '1 hour' },
  { minutes: 0, label: 'Never' },
] as const satisfies { minutes: AutoLockMinutes; label: TranslationKey }[]

export function AutoLockMenuItem() {
  const { t } = useTranslation()
  const minutes = walletSessionStore.useAutoLockMinutes()

  return (
    <UiSelectListItem
      icon={TimerIcon}
      title={t('Auto-lock')}
      options={AUTO_LOCK_OPTIONS.map(option => ({
        value: String(option.minutes),
        label: t(option.label),
      }))}
      value={String(minutes)}
      onValueChange={value => walletSessionStore.setAutoLockMinutes(Number(value))}
    />
  )
}
