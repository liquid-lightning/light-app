import { z } from 'zod/mini'

const nonEmpty = z.string().check(z.minLength(1))

// Validated twice: by `vite.config.ts` before dev/build starts (index.html
// substitutes `%VITE_*%` at build time, where a missing value would ship as
// literal text) and by `config.ts` at runtime.
export const envSchema = z.object({
  VITE_APP_NAME: nonEmpty,
  // Public origin of the deployed app; Open Graph needs absolute URLs.
  VITE_APP_URL: z.url(),
  VITE_API_URL: z.nullable(z.optional(z.string())),
  // Reown Cloud project: https://dashboard.reown.com
  VITE_REOWN_PROJECT_ID: nonEmpty,
})
