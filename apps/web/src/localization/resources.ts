import en from './resources/en.json'

export const resources = {
  en: {
    translation: en,
  },
} as const

export type Language = keyof typeof resources
