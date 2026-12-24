# Environments

The app ships to four environments: `dev`, `regtest`, `staging`, and
`production`. For each one the same name is used everywhere:

| Environment  | File                  | EAS profile  | `APP_ENV`    | Update channel |
| ------------ | --------------------- | ------------ | ------------ | -------------- |
| `dev`        | `envs/dev.env`        | `dev`        | `dev`        | `dev`          |
| `regtest`    | `envs/regtest.env`    | `regtest`    | `regtest`    | `regtest`      |
| `staging`    | `envs/staging.env`    | `staging`    | `staging`    | `staging`      |
| `production` | `envs/production.env` | `production` | `production` | `production`   |

All environments share one bundle id and package name. Which environment a
release goes to follows from its tag — see
[releasing.md](releasing.md#branches-tags-and-environments).

## Local Development

`bun run start`, `bun run ios`, and `bun run android` read `envs/local.env`.
It is git-ignored and yours alone: copy any environment's file and edit it.

```bash
cp envs/staging.env envs/local.env
```

Without it they read `envs/dev.env`. After editing, restart Metro: the app gets
its config from Metro, so nothing is rebuilt.

### Lightning (ember) For Development

Lightning is available only on a network with an ember deployment. To use one:

1. In `envs/local.env` set `LIGHTNING_EMBER_URL` (`https://host:port`),
   `LIGHTNING_EMBER_NETWORK` (`liquid`, `liquid-testnet` or `liquid-regtest`), and
   `LIGHTNING_EMBER_CA_PEM`, `LIGHTNING_EMBER_APP_CERT_PEM`, `LIGHTNING_EMBER_APP_KEY_PEM`:
   paths to the operator's PEM files, absolute or relative to `apps/mobile`. Keep the files
   outside the repository.
2. For several networks give each variable a comma-separated list, one entry per
   deployment and in the same order in all five. A network takes one deployment.
3. Restart Metro (`bun run start`, which clears its cache).

Lightning stays off until all five are set. Config loading fails if any is set for
`staging` or `production`: release builds embed their config in the binary.

## The Config Is One File

[`env.ts`](../env.ts) picks the file — `envs/$APP_ENV.env` when `APP_ENV` is
set, as in every release build, otherwise `envs/local.env` — and validates it
with Zod. Apart from `APP_ENV`, `RELEASE` (the release tag), `STORYBOOK_ENABLED`
(set by `bun run storybook`, refused with a release tag or outside `dev` and
`regtest`) and `STORYBOOK_CAPTURE` (set by `bun run storybook:capture`, refused
without `STORYBOOK_ENABLED`) nothing is read from the shell, so a stray `.env`
file or shell variable cannot change a build.

### Adding A Variable

Add it to every file in `envs/` and declare it in the appropriate schema in
[`env.ts`](../env.ts). A missing or malformed value fails the build with a
message naming the file to fix, rather than surfacing as `undefined` at runtime.

```typescript
const client = z.object({
  APP_ENV: z.enum(['dev', 'regtest', 'staging', 'production']),
  RELEASE: z.string().regex(RELEASE_TAG).optional(),
  // Add your runtime variables here
})
```

`client` values reach the app through `extra` in the app config. They are not
part of the fingerprint, so changing one ships as an OTA update.

## Secrets

The app holds no secrets. Everything in its config ends up in the shipped
bundle or binary, where anyone can read it, so every value in `envs/` is
public by definition — API URLs, Sentry DSNs, analytics keys. Anything that
must stay secret belongs on a backend.

Secrets the build itself needs — a Sentry auth token for uploading source maps,
a private registry token — are not app config. Store them as
[EAS environment variables](https://docs.expo.dev/eas/environment-variables/)
with `secret` visibility (or as CI secrets, like `EXPO_TOKEN`), never in a file
in the repository.

## Update Channels

A build only receives updates published to its channel, and the channel is its
environment. [`app.config.ts`](../app.config.ts) sets it from `APP_ENV`, so a
local build gets the right one too; the profiles in [`eas.json`](../eas.json)
repeat it so the build pages on expo.dev show it.

Within a channel an update can reach part of the users:

```bash
eas update --channel staging --rollout-percentage 10 ...
```

## Adding An Environment

1. **Create `envs/myenv.env`** with `APP_ENV=myenv` and every variable.

2. **Add it to the `APP_ENV` enum in [`env.ts`](../env.ts).**

3. **Add a build and a submit profile in [`eas.json`](../eas.json).** The build
   profile extends `release`, which carries every shared setting:

   ```json
   {
     "build": {
       "myenv": {
         "extends": "release",
         "channel": "myenv",
         "env": {
           "APP_ENV": "myenv"
         }
       }
     },
     "submit": {
       "myenv": {
         "android": { "track": "internal" }
       }
     }
   }
   ```

4. **Add it to the `profile` options** in
   [build-release.yml](../.eas/workflows/build-release.yml).

5. **Attach it to a channel** in `CHANNEL_PROFILES` in
   [`tools/release/src/cli.ts`](../../../tools/release/src/cli.ts), so
   releases of that channel ship to it.

## Removing An Environment

Undo the same five steps: delete its file in `envs/`, then remove it from the
`APP_ENV` enum, `eas.json`, the workflow options, and `CHANNEL_PROFILES`.
