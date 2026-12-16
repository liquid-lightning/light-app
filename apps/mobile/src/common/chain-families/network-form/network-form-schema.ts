import type { TFunction } from 'i18next'
import { z } from 'zod'

export const MAX_NETWORK_NAME_LENGTH = 40

// The core keeps any non-empty string; a backend or explorer is only reachable over http(s).
// A pattern rather than `URL`: React Native's `URL` does not implement `protocol`.
const HTTP_URL_PATTERN = /^https?:\/\/[^\s/?#]+(?:[/?#]\S*)?$/iu

/** The network's name: adding names it, editing keeps the record's own. */
export function networkNameSchemaOf(t: TFunction, isEditing: boolean) {
  if (isEditing) return z.string()

  return z
    .string()
    .trim()
    .min(1, { error: () => t('Enter a network name.') })
    .max(MAX_NETWORK_NAME_LENGTH, { error: () => t('The name is too long.') })
}

/** The URL of the backend the network is read through; `missingMessage` asks for it. */
export function backendUrlSchemaOf(t: TFunction, missingMessage: string) {
  return z
    .string()
    .trim()
    .min(1, { error: () => missingMessage })
    .regex(HTTP_URL_PATTERN, {
      error: () => t('Enter a URL starting with http:// or https://.'),
    })
}

/** The explorer the network's links lead to; empty is none. */
export function explorerUrlSchemaOf(t: TFunction) {
  return z
    .string()
    .trim()
    .transform((text, ctx) => {
      if (text === '') return undefined
      if (!HTTP_URL_PATTERN.test(text)) {
        ctx.addIssue({
          code: 'custom',
          message: t('Enter a URL starting with http:// or https://.'),
        })

        return z.NEVER
      }

      return text
    })
}
