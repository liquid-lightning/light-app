import { useTranslation } from 'react-i18next'
import { Uniwind, useUniwind } from 'uniwind'

import type { TranslationKey } from '@/core/localization/resources'
import UiRadioGroupListItem from '@/ui/UiRadioGroup/list-item'

type ThemeValue = 'light' | 'dark' | 'system'

// `label` holds the source key, not a translated string: this constant is
// evaluated once at module scope, so translating here would freeze the copy at
// whatever locale was active on first import.
const THEME_OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const satisfies { value: ThemeValue; label: TranslationKey }[]

export function ThemeMenuItem() {
  const { t } = useTranslation()
  const { theme, hasAdaptiveThemes } = useUniwind()
  const activeTheme: ThemeValue = hasAdaptiveThemes ? 'system' : theme

  return (
    <UiRadioGroupListItem
      title={t('Appearance')}
      options={THEME_OPTIONS.map(option => ({ value: option.value, label: t(option.label) }))}
      value={activeTheme}
      onValueChange={value => Uniwind.setTheme(value)}
    />
  )
}
