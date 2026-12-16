import i18n from 'i18next'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { type Language, resources } from './resources'

export type TranslationKey = keyof (typeof resources)['en']['translation']

const STORAGE_KEY = 'locale'

export const DEFAULT_LOCALE: Language = 'en'

const storedLocale = localStorage.getItem(STORAGE_KEY)

export const locale: Language =
  storedLocale && storedLocale in resources ? (storedLocale as Language) : DEFAULT_LOCALE

/**
 * Direct translator for code outside React. Safe at module level only because
 * `changeLanguage` reloads the app; components use `useTranslate`.
 */
export const translate = i18n.t.bind(i18n)

export const useTranslate = () => {
  const { t } = useTranslation()

  return { translate: t }
}

export const changeLanguage = (lang: Language) => {
  localStorage.setItem(STORAGE_KEY, lang)

  window.location.reload()
}

export const useSelectedLanguage = () => {
  const { i18n } = useTranslation()

  const setLanguage = useCallback((lang: Language) => {
    changeLanguage(lang)
  }, [])

  return { language: i18n.language, setLanguage }
}
