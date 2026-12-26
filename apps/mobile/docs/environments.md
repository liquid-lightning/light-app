# Environments

The app ships to three environments: `dev`, `staging`, and `production`. For
each one the same name is used everywhere:

| Environment  | File                  | EAS profile  | `APP_ENV`    | Update channel |
| ------------ | --------------------- | ------------ | ------------ | -------------- |
| `dev`        | `envs/dev.env`        | `dev`        | `dev`        | `dev`          |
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

### Lightning (ember)

The server's address and network are in the environment's file: `LIGHTNING_EMBER_URL` and
`LIGHTNING_EMBER_NETWORK` (`liquid`, `liquid-testnet` or `liquid-regtest`).

Its certificates and key ship inside the app but not in this public repository. Get
`ca.pem`, `app-cert.pem` and `app-key.pem` from the team and put them in the git-ignored
`apps/mobile/credentials/ember/`; the app does not start without them. EAS builds take
them from the project's `production` environment variables.

For several networks give each `LIGHTNING_EMBER_*` variable, the `_PEM` paths included, a
comma-separated list in the same order.

A node lives on the deployment that created it: changing the URL of an environment with
users cuts them off from their nodes and the funds there.

## The Config Is One File

[`env.ts`](../env.ts) picks the file — `envs/$APP_ENV.env` when `APP_ENV` is
set, as in every release build, otherwise `envs/local.env` — and validates it
with Zod. Apart from `APP_ENV`, `RELEASE` (the release tag), `STORYBOOK_ENABLED`
(set by `bun run storybook`, refused with a release tag or outside `dev`),
`STORYBOOK_CAPTURE` (set by `bun run storybook:capture`, refused without
`STORYBOOK_ENABLED`) and `LIGHTNING_EMBER_*_PEM`, nothing is read from the shell,
so a stray `.env` file or shell variable cannot change a build.

### Adding A Variable

Add it to every file in `envs/` and declare it in the appropriate schema in
[`env.ts`](../env.ts). A missing or malformed value fails the build with a
message naming the file to fix, rather than surfacing as `undefined` at runtime.

```typescript
const client = z.object({
  APP_ENV: z.enum(['dev', 'staging', 'production']),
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
