import { ListGroup, Select } from 'heroui-native'
import { PaletteIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Uniwind, useUniwind } from 'uniwind'

import type { TranslationKey } from '@/core/localization/resources'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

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

  const current = THEME_OPTIONS.find(option => option.value === activeTheme) ?? THEME_OPTIONS[2]

  return (
    <Select
      presentation='dialog'
      value={{ value: current.value, label: t(current.label) }}
      onValueChange={option => {
        const next = THEME_OPTIONS.find(item => item.value === option?.value)
        if (next) Uniwind.setTheme(next.value)
      }}
    >
      <Select.Trigger variant='unstyled' asChild>
        <ListGroup.Item>
          <ListGroup.ItemPrefix>
            <UiLucideIcon as={PaletteIcon} size={20} className='text-accent' />
          </ListGroup.ItemPrefix>
          <ListGroup.ItemContent>
            <ListGroup.ItemTitle>{t('Appearance')}</ListGroup.ItemTitle>
            <ListGroup.ItemDescription>{t(current.label)}</ListGroup.ItemDescription>
          </ListGroup.ItemContent>
          <ListGroup.ItemSuffix />
        </ListGroup.Item>
      </Select.Trigger>
      <Select.Portal>
        <Select.Overlay />
        <Select.Content presentation='dialog'>
          <Select.ListLabel>{t('Appearance')}</Select.ListLabel>
          {THEME_OPTIONS.map(option => (
            <Select.Item key={option.value} value={option.value} label={t(option.label)} />
          ))}
        </Select.Content>
      </Select.Portal>
    </Select>
  )
}
