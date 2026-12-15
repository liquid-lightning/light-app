import { ListGroup, Select } from 'heroui-native'
import { GlobeIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useSelectedLanguage } from '@/core'
import { type Language, resources } from '@/core/localization/resources'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

// Endonyms: a language is named in its own language on a language picker, so
// these are proper nouns rather than translatable copy.
const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  uk: 'Українська',
}

const LANGUAGES = Object.keys(resources) as Language[]

export function LangMenuItem() {
  const { t } = useTranslation()
  const { language, setLanguage } = useSelectedLanguage()

  const nameOf = (code: string) => LANGUAGE_NAMES[code] ?? code

  return (
    <Select
      presentation='dialog'
      value={{ value: language, label: nameOf(language) }}
      onValueChange={option => {
        const next = LANGUAGES.find(code => code === option?.value)
        if (next) setLanguage(next)
      }}
    >
      <Select.Trigger variant='unstyled' asChild>
        <ListGroup.Item>
          <ListGroup.ItemPrefix>
            <UiLucideIcon as={GlobeIcon} size={20} className='text-accent' />
          </ListGroup.ItemPrefix>
          <ListGroup.ItemContent>
            <ListGroup.ItemTitle>{t('Language')}</ListGroup.ItemTitle>
            <ListGroup.ItemDescription>{nameOf(language)}</ListGroup.ItemDescription>
          </ListGroup.ItemContent>
          <ListGroup.ItemSuffix />
        </ListGroup.Item>
      </Select.Trigger>
      <Select.Portal>
        <Select.Overlay />
        <Select.Content presentation='dialog'>
          <Select.ListLabel>{t('Language')}</Select.ListLabel>
          {LANGUAGES.map(code => (
            <Select.Item key={code} value={code} label={nameOf(code)} />
          ))}
        </Select.Content>
      </Select.Portal>
    </Select>
  )
}
