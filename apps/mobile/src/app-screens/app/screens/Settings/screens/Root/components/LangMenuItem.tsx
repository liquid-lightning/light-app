import { GlobeIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useSelectedLanguage } from '@/core'
import { type Language, resources } from '@/core/localization/resources'
import UiSelectListItem from '@/ui/UiSelect/list-item'

// Endonyms: a language is named in its own language on a language picker, so
// these are proper nouns rather than translatable copy.
const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  uk: 'Українська',
}

const LANGUAGE_OPTIONS = (Object.keys(resources) as Language[]).map(code => ({
  value: code,
  label: LANGUAGE_NAMES[code] ?? code,
}))

export function LangMenuItem() {
  const { t } = useTranslation()
  const { language, setLanguage } = useSelectedLanguage()

  return (
    <UiSelectListItem
      icon={GlobeIcon}
      title={t('Language')}
      options={LANGUAGE_OPTIONS}
      value={language}
      onValueChange={setLanguage}
    />
  )
}
