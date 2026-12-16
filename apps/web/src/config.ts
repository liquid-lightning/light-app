import packageJson from '../package.json'
import { envSchema } from './env'

export const config = {
  BUILD_VERSION: packageJson.version,
  MODE: import.meta.env.MODE,
  ...envSchema.parse(import.meta.env),
}
