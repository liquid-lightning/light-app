import { BottomSheet, Button, Column, Host, Picker, Row, Spacer, Text } from '@expo/ui'
import { GlobeIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Presets } from 'react-native-pulsar'

import { SettingsMenuItem } from '@/app-screens/app/screens/Settings/components/SettingsMenuItem'
import { useSelectedLanguage } from '@/core'
import { Language, resources } from '@/core/localization/resources'

// Endonyms: a language is named in its own language on a language picker, so
// these are proper nouns rather than translatable copy.
const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  uk: 'Українська',
}

export function LangMenuItem() {
  const { t } = useTranslation()
  const { language, setLanguage } = useSelectedLanguage()
  const [value, setValue] = useState<string>(language)

  const [isPresented, setIsPresented] = useState(false)

  return (
    <>
      <SettingsMenuItem
        onPress={() => setIsPresented(true)}
        icon={GlobeIcon}
        iconTone='accent'
        title={t('Language')}
        subtitle={LANGUAGE_NAMES[language] || language}
      />

      <Host style={{ flex: 1 }}>
        <BottomSheet
          isPresented={isPresented}
          onDismiss={() => setIsPresented(false)}
          snapPoints={['half']}
        >
          <Column spacing={12}>
            <Row style={{ width: '100%' }}>
              <Button
                onPress={() => {
                  Presets.System.selection()
                  setIsPresented(false)
                }}
              >
                <Text>{t('Close')}</Text>
              </Button>

              <Spacer flexible />

              <Button
                onPress={() => {
                  Presets.System.selection()
                  setLanguage(value as Language)
                }}
              >
                <Text>{t('Save')}</Text>
              </Button>
            </Row>

            <Spacer flexible />

            <Picker
              selectedValue={value}
              onValueChange={itemValue => {
                Presets.System.selection()
                setValue(String(itemValue))
              }}
              appearance='wheel'
            >
              {Object.keys(resources).map(el => (
                <Picker.Item key={el} label={LANGUAGE_NAMES[el] || el} value={el} />
              ))}
            </Picker>
            <Spacer flexible />
          </Column>
        </BottomSheet>
      </Host>
    </>
  )
}
