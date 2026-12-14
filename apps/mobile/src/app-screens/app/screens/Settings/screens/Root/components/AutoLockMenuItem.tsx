import type { AutoLockMinutes } from '@repo/wallet-core'
import { Select } from 'heroui-native'
import { TimerIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsMenuItem } from '@/app-screens/app/screens/Settings/components/SettingsMenuItem'
import type { TranslationKey } from '@/core/localization/resources'
import { walletSessionStore } from '@/store/modules/wallet-session'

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
  const [minutes, setMinutes] = useState(walletSessionStore.getAutoLockMinutes)

  const current =
    AUTO_LOCK_OPTIONS.find(option => option.minutes === minutes) ?? AUTO_LOCK_OPTIONS[1]

  return (
    <Select
      presentation='dialog'
      value={{ value: String(current.minutes), label: t(current.label) }}
      onValueChange={option => {
        if (option) setMinutes(walletSessionStore.setAutoLockMinutes(Number(option.value)))
      }}
    >
      <Select.Trigger variant='unstyled' asChild>
        <SettingsMenuItem
          icon={TimerIcon}
          iconTone='accent'
          title={t('Auto-lock')}
          subtitle={t(current.label)}
        />
      </Select.Trigger>
      <Select.Portal>
        <Select.Overlay />
        <Select.Content presentation='dialog'>
          <Select.ListLabel>{t('Auto-lock')}</Select.ListLabel>
          {AUTO_LOCK_OPTIONS.map(option => (
            <Select.Item
              key={option.minutes}
              value={String(option.minutes)}
              label={t(option.label)}
            />
          ))}
        </Select.Content>
      </Select.Portal>
    </Select>
  )
}
