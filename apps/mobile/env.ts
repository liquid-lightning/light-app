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

const {
  LIGHTNING_EMBER_URL,
  LIGHTNING_EMBER_NETWORK,
  LIGHTNING_EMBER_CA_PEM_FILE,
  LIGHTNING_EMBER_APP_CERT_PEM_FILE,
  LIGHTNING_EMBER_APP_KEY_PEM_FILE,
  ...fileSource
} = dotenv.parse(fs.readFileSync(envFile))

const source: Record<string, string | undefined> = {
  ...fileSource,
  ...(APP_ENV && { APP_ENV }),
  RELEASE: process.env.RELEASE,
}

function fail(message: string): never {
  console.error(`❌ ${message}\n❌ Fix the values in ${envFile}.`)
  process.exit(1)
}

// One ember deployment for development: its gRPC URL, ember's network name and
// the operator's PEM files (paths relative to apps/mobile, kept in the
// git-ignored envs/secrets/). All or none. The app gets the files' contents;
// release builds embed their config in the binary, so only dev and regtest
// may carry them.
const lightningVars = {
  LIGHTNING_EMBER_URL,
  LIGHTNING_EMBER_NETWORK,
  LIGHTNING_EMBER_CA_PEM_FILE,
  LIGHTNING_EMBER_APP_CERT_PEM_FILE,
  LIGHTNING_EMBER_APP_KEY_PEM_FILE,
}
const lightningSet = Object.entries(lightningVars).filter(([, value]) => value)

if (lightningSet.length > 0) {
  if (source.APP_ENV === 'staging' || source.APP_ENV === 'production')
    fail(
      `LIGHTNING_EMBER_* must not be set for APP_ENV=${source.APP_ENV}: release builds embed their config. Only dev and regtest may set them.`,
    )

  const missing = Object.entries(lightningVars)
    .filter(([, value]) => !value)
    .map(([name]) => name)

  if (missing.length > 0)
    fail(`LIGHTNING_EMBER_* are all or nothing; missing: ${missing.join(', ')}.`)

  const readPem = (name: string, file: string) => {
    const pemPath = path.resolve(__dirname, file)

    if (!fs.existsSync(pemPath)) fail(`${name}: ${pemPath} does not exist.`)

    return fs.readFileSync(pemPath, 'utf8')
  }

  Object.assign(source, {
    LIGHTNING_EMBER_URL,
    LIGHTNING_EMBER_NETWORK,
    LIGHTNING_EMBER_CA_PEM: readPem('LIGHTNING_EMBER_CA_PEM_FILE', LIGHTNING_EMBER_CA_PEM_FILE!),
    LIGHTNING_EMBER_APP_CERT_PEM: readPem(
      'LIGHTNING_EMBER_APP_CERT_PEM_FILE',
      LIGHTNING_EMBER_APP_CERT_PEM_FILE!,
    ),
    LIGHTNING_EMBER_APP_KEY_PEM: readPem(
      'LIGHTNING_EMBER_APP_KEY_PEM_FILE',
      LIGHTNING_EMBER_APP_KEY_PEM_FILE!,
    ),
  })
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
  /** Development ember deployment (all or none, dev and regtest only): its gRPC URL. */
  LIGHTNING_EMBER_URL: z.url().optional(),
  /** Ember's name of the deployment's network. */
  LIGHTNING_EMBER_NETWORK: z.enum(['liquid', 'liquid-testnet', 'liquid-regtest']).optional(),
  /** The deployment's CA, the app certificate and its key: PEM contents of the `*_FILE` vars. */
  LIGHTNING_EMBER_CA_PEM: z.string().optional(),
  LIGHTNING_EMBER_APP_CERT_PEM: z.string().optional(),
  LIGHTNING_EMBER_APP_KEY_PEM: z.string().optional(),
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
