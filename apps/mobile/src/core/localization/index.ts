import { getLocales } from 'expo-localization'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { I18nManager } from 'react-native'

import { setDayjsLocale } from '@/helpers/formatters'

import { resources } from './resources'
import { getLanguage } from './utils'
export * from './utils'

const deviceLanguage = getLocales()[0]?.languageCode ?? 'en'

const language = getLanguage() || deviceLanguage

void i18n.use(initReactI18next).init({
  resources,
  lng: language,
  fallbackLng: 'en',

  // Keys are the source text itself, so a period or colon inside a sentence
  // must not be parsed as a key path or namespace. Mirrored in the
  // `CustomTypeOptions` augmentation in `./react-i18next.d.ts`.
  keySeparator: false,
  nsSeparator: false,

  // allows integrating dynamic values into translations.
  interpolation: {
    escapeValue: false, // escape passed in values to avoid XSS injections
  },
})

// Is it a RTL language?
export const isRTL: boolean = i18n.dir() === 'rtl'

I18nManager.allowRTL(isRTL)
I18nManager.forceRTL(isRTL)

setDayjsLocale(language)

export default i18n
