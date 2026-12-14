import 'tsx/cjs'
import fs from 'fs'
import path from 'path'

import dotenv from 'dotenv'
import z from 'zod'

const __dirname = path.resolve()

/** `YY.M.MICRO`, optionally `-canary.N` or `-rc.N`: the release tag being built. */
const RELEASE_TAG = /^\d+\.\d+\.\d+(?:-(?:canary|rc)\.\d+)?$/

// A release build names its environment in APP_ENV (set by its EAS profile or
// the release workflow). Local development sets none and reads envs/local.env,
// or envs/dev.env until you create one.
//
// The config is exactly that file: apart from APP_ENV and RELEASE nothing is
// read from process.env, so .env files that Expo CLI loads on its own, or a
// stale shell variable, can never leak into a build.
const APP_ENV = process.env.APP_ENV
const envFile = path.resolve(
  __dirname,
  'envs',
  APP_ENV
    ? `${APP_ENV}.env`
    : fs.existsSync(path.resolve(__dirname, 'envs/local.env'))
      ? 'local.env'
      : 'dev.env',
)

if (!fs.existsSync(envFile)) {
  console.error(`❌ ${envFile} does not exist: APP_ENV must name a file in envs/.`)
  process.exit(1)
}

const source = {
  ...dotenv.parse(fs.readFileSync(envFile)),
  ...(APP_ENV && { APP_ENV }),
  RELEASE: process.env.RELEASE,
}

const client = z.object({
  APP_ENV: z.enum(['dev', 'regtest', 'staging', 'production']),
  /** Release tag; unset in local development and local builds. */
  RELEASE: z.string().regex(RELEASE_TAG).optional(),
  /** WalletConnect (Reown) project id; without it and the wallet URL WalletConnect does not start. */
  WALLETCONNECT_PROJECT_ID: z.string().min(1).optional(),
  /** The wallet's metadata URL that WalletKit shows to dApps. */
  WALLETCONNECT_WALLET_URL: z.url().optional(),
  /** The wallet's icon that WalletKit shows to dApps; none when unset. */
  WALLETCONNECT_WALLET_ICON_URL: z.url().optional(),
})

const buildTime = z.object({
  BUNDLE_ID: z.string().default('com.lukachi.templateapp'), // ios bundle id
  PACKAGE: z.string().default('com.lukachi.templateapp'), // android package name
  NAME: z.string().default('Lightspear'), // app name
  SLUG: z.string().default('lightspear'), // app slug
  EXPO_ACCOUNT_OWNER: z.string().default('lukachi'), // expo account owner
  EAS_PROJECT_ID: z.string().default('40c83c51-180e-486a-bb1e-290cd69e8fe3'), // eas project id
  SCHEME: z.string().default('lightspear'), // app scheme
})

const parsed = buildTime.and(client).safeParse(source)

if (parsed.success === false) {
  console.error(
    '❌ Invalid environment variables:',
    z.treeifyError(parsed.error).properties,
    `\n❌ Fix the values in ${envFile} (APP_ENV and RELEASE may also come from the shell).`,
    `\n💡 Tip: If you recently updated the file and the error still persists, try restarting the server with the -cc flag to clear the cache.`,
  )
  process.exit(1)
}

const Env = parsed.data
const ClientEnv = client.parse(source)

/** Store version of a release: its tag without the prerelease label. */
const appVersion = Env.RELEASE?.split('-')[0] ?? '0.0.0'

export { Env, ClientEnv, appVersion }
