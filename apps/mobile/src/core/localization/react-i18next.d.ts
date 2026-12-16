import type en from './locales/en.json'

// The source catalog is the key authority: keys and interpolation types are
// inferred from `en.json` rather than maintained as a parallel union.
//
// `keySeparator` and `nsSeparator` are disabled because keys are the source
// text itself — periods and colons inside a sentence must not be read as
// structure. These must stay aligned with `i18n.init` in `./index.ts`.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    keySeparator: false
    nsSeparator: false
    returnObjects: false
    resources: {
      translation: typeof en
    }
  }
}
