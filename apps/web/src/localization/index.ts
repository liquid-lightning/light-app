import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import { setDayjsLocale } from '@/helpers/formatters'
import { resources } from '@/localization/resources'

import { DEFAULT_LOCALE, locale } from './utils'

// Flat source-text catalog: keys are the English copy itself, so `.` and `:`
// inside sentences must not be treated as key/namespace separators.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    keySeparator: false
    nsSeparator: false
    returnObjects: false
    strictKeyChecks: true
    resources: (typeof resources)['en']
  }
}

// for all options read: https://www.i18next.com/overview/configuration-options
void i18n.use(initReactI18next).init({
  lng: locale,
  fallbackLng: DEFAULT_LOCALE,
  resources,
  keySeparator: false,
  nsSeparator: false,
  returnObjects: false,
  interpolation: {
    escapeValue: false, // not needed for react as it escapes by default
  },
})

setDayjsLocale(locale)

export default i18n
