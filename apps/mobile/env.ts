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
// The config is exactly that file: apart from APP_ENV, RELEASE, STORYBOOK_ENABLED
// and STORYBOOK_CAPTURE nothing is read from process.env, so .env files that Expo
// CLI loads on its own, or a stale shell variable, can never leak into a build.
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
  // Set by `bun run storybook` only: Metro swaps the app's entry for Storybook's (metro.config.js).
  STORYBOOK_ENABLED: process.env.STORYBOOK_ENABLED,
  // Set by `bun run storybook:capture` only: Storybook as the screenshot run needs it.
  STORYBOOK_CAPTURE: process.env.STORYBOOK_CAPTURE,
}

/** Comma-separated values, one per ember deployment and in the same order in every variable. */
const perDeployment = <T extends z.ZodType<string, string>>(value: T) =>
  z
    .string()
    .transform(list => list.split(',').map(item => item.trim()))
    .pipe(z.array(value))

/** A PEM file's path (absolute or relative to apps/mobile), read into its contents. */
const pemFile = z
  .string()
  .refine(file => fs.existsSync(path.resolve(__dirname, file)), 'File not found')
  .transform(file => fs.readFileSync(path.resolve(__dirname, file), 'utf8'))

const client = z
  .object({
    APP_ENV: z.enum(['dev', 'regtest', 'staging', 'production']),
    /** Release tag; unset in local development and local builds. */
    RELEASE: z.string().regex(RELEASE_TAG).optional(),
    /** WalletConnect (Reown) project id; without it and the wallet URL WalletConnect does not start. */
    WALLETCONNECT_PROJECT_ID: z.string().min(1).optional(),
    /** The wallet's metadata URL that WalletKit shows to dApps. */
    WALLETCONNECT_WALLET_URL: z.url().optional(),
    /** The wallet's icon that WalletKit shows to dApps; none when unset. */
    WALLETCONNECT_WALLET_ICON_URL: z.url().optional(),
    /** Development ember deployments, one per network: gRPC URL, ember's network name, and the operator's CA, app certificate and app key (PEM files). */
    LIGHTNING_EMBER_URL: perDeployment(z.url()).optional(),
    LIGHTNING_EMBER_NETWORK: perDeployment(
      z.enum(['liquid', 'liquid-testnet', 'liquid-regtest']),
    ).optional(),
    LIGHTNING_EMBER_CA_PEM: perDeployment(pemFile).optional(),
    LIGHTNING_EMBER_APP_CERT_PEM: perDeployment(pemFile).optional(),
    LIGHTNING_EMBER_APP_KEY_PEM: perDeployment(pemFile).optional(),
    /** Storybook for the screenshot run: no fullscreen button over the screens. */
    STORYBOOK_CAPTURE: z.stringbool().optional(),
  })
  // Release builds embed this config in the binary: ember credentials never go there.
  .refine(
    env =>
      env.APP_ENV === 'dev' ||
      env.APP_ENV === 'regtest' ||
      Object.keys(env).every(key => !key.startsWith('LIGHTNING_EMBER_')),
    { message: 'LIGHTNING_EMBER_* are for dev and regtest only', path: ['APP_ENV'] },
  )
  .refine(
    env => {
      const counts = [
        env.LIGHTNING_EMBER_URL,
        env.LIGHTNING_EMBER_NETWORK,
        env.LIGHTNING_EMBER_CA_PEM,
        env.LIGHTNING_EMBER_APP_CERT_PEM,
        env.LIGHTNING_EMBER_APP_KEY_PEM,
      ].flatMap(list => (list ? [list.length] : []))

      return new Set(counts).size <= 1
    },
    {
      message: 'LIGHTNING_EMBER_* list as many deployments in every variable',
      path: ['LIGHTNING_EMBER_URL'],
    },
  )
  .refine(
    ({ LIGHTNING_EMBER_NETWORK: networks = [] }) => new Set(networks).size === networks.length,
    { message: 'One deployment per network', path: ['LIGHTNING_EMBER_NETWORK'] },
  )

const buildTime = z.object({
  BUNDLE_ID: z.string().default('com.lukachi.templateapp'), // ios bundle id
  PACKAGE: z.string().default('com.lukachi.templateapp'), // android package name
  NAME: z.string().default('Lightspear'), // app name
  SLUG: z.string().default('lightspear'), // app slug
  EXPO_ACCOUNT_OWNER: z.string().default('lukachi'), // expo account owner
  EAS_PROJECT_ID: z.string().default('40c83c51-180e-486a-bb1e-290cd69e8fe3'), // eas project id
  SCHEME: z.string().default('lightspear'), // app scheme
  /** Bundles Storybook in place of the app: local dev-client runs only. */
  STORYBOOK_ENABLED: z.stringbool().optional(),
})

const parsed = buildTime
  .and(client)
  // Storybook is a development tool: a release build never bundles it.
  .refine(
    env =>
      env.STORYBOOK_ENABLED !== true ||
      (env.RELEASE === undefined && (env.APP_ENV === 'dev' || env.APP_ENV === 'regtest')),
    { message: 'STORYBOOK_ENABLED is for local development only', path: ['STORYBOOK_ENABLED'] },
  )
  .refine(env => env.STORYBOOK_CAPTURE !== true || env.STORYBOOK_ENABLED === true, {
    message: 'STORYBOOK_CAPTURE is for a Storybook run only',
    path: ['STORYBOOK_CAPTURE'],
  })
  .safeParse(source)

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
