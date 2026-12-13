import * as Updates from 'expo-updates'
import i18n from 'i18next'
import { useCallback } from 'react'
import { I18nManager, NativeModules, Platform } from 'react-native'
import { useMMKVString } from 'react-native-mmkv'

import { storage } from '@/core/storage'
import { setDayjsLocale } from '@/helpers/formatters'

import type { Language } from './resources'

export const LOCAL = 'local'

export const getLanguage = (): Language => (storage.getString(LOCAL) as Language) || 'en'

export const changeLanguage = (lang: Language) => {
  void i18n.changeLanguage(lang)
  if (lang === 'ar') {
    I18nManager.allowRTL(true)
    I18nManager.forceRTL(true)
  } else {
    I18nManager.allowRTL(false)
    I18nManager.forceRTL(false)
  }

  setDayjsLocale(lang)

  // TODO: mb remove after fix rtl in ios
  if (Platform.OS === 'ios' || Platform.OS === 'android') {
    if (__DEV__) NativeModules.DevSettings?.reload?.()
    setTimeout(async () => {
      await Updates.reloadAsync()
    }, 300)
  } else if (Platform.OS === 'web') {
    window.location.reload()
  }
}

export const useSelectedLanguage = () => {
  const [language, setLang] = useMMKVString(LOCAL)

  const setLanguage = useCallback(
    (lang: Language) => {
      setLang(lang)
      if (lang !== undefined) changeLanguage(lang as Language)
    },
    [setLang],
  )

  return { language: (language as Language) || 'en', setLanguage }
}
