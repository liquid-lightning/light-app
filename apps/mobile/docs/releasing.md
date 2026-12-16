# Releasing

A release is a tag. Creating it changes nothing; a maintainer then starts its
build by hand, which:

1. publishes a GitHub Release with the tag's release notes;
2. starts the EAS build workflow once for each environment of the tag's channel;
3. per environment, ships an OTA update when a build with the same native
   fingerprint exists, and otherwise builds the app and uploads it to the
   stores.

```text
git tag 26.12.0-rc.1 && git push origin 26.12.0-rc.1
       ↓
bun run release → Start a release build   (or Actions → Release → Run workflow)
       ↓
GitHub Release + eas workflow:run build-release.yml (profile: staging)
       ↓
fingerprint has a build?  YES → OTA update to the `staging` channel
                          NO  → build → TestFlight + Play closed testing
```

## Branches, Tags, And Environments

| Branch       | Tag                   | Channel  | Environments     |
| ------------ | --------------------- | -------- | ---------------- |
| `main`       | `YY.M.MICRO-canary.N` | `canary` | `dev`, `regtest` |
| `staging`    | `YY.M.MICRO-rc.N`     | `rc`     | `staging`        |
| `production` | `YY.M.MICRO`          | `stable` | `production`     |

`main` is where development happens. Create `staging` and `production` from it
when the project needs them; until then only canary releases are possible.

- **Promotions** are ordinary pull requests: `main` → `staging` →
  `production`, each followed by a new tag.
- **A hotfix** is a pull request into `production`, tagged with the next MICRO,
  then merged back into `main`.

Each environment is a separate build with its own `APP_ENV` and update
channel — see [environments.md](environments.md). How a build reaches people
is a separate choice: the stores, TestFlight, or a direct install.

## Versions

Calendar versions, the same scheme for every channel:

- `YY.M` is the month a release line was cut (its first rc) and stays for that
  line: an rc cut on 30 January that ships on 5 February is `27.1.0`.
- `MICRO` is `0` for the first line of a month and goes up for every further
  line or hotfix with the same `YY.M`.
- `N` counts prereleases per version, starting at 1.
- No zero padding: semver forbids leading zeros (`26.1.0`, not `26.01.0`).

`bun run release` → **Suggest the next tags** prints the next tag name for each
branch.

What each part of a build gets:

| Field                                       | Value                                                                                    |
| ------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Store version (`version`, `versionName`)    | The tag without its label: `26.12.0`. Digits only, as Apple requires                     |
| Build number (`buildNumber`, `versionCode`) | One counter per platform kept by EAS (`appVersionSource: remote`), raised on every build |
| Label in the app (`Config.RELEASE`)         | The whole tag: `26.12.0-rc.1`                                                            |

Neither the version nor the label is part of the fingerprint, so a new release
without native changes ships as an OTA update, and the label updates with it.
Local builds have no tag: version `0.0.0`, no label.

## Release Notes

Every user-facing change adds one Markdown file under
[`.changelog/entries/`](../../../.changelog):

```md
---
type: fixed
---

Fixed login loop after an expired session.
```

Add one with `bun run release` → **Add a change entry**; it asks for the type,
the note, and the id, and creates the file for you to commit with the change.

| Type       | Use for                                |
| ---------- | -------------------------------------- |
| `added`    | new feature or capability              |
| `changed`  | change to existing behavior or UI      |
| `fixed`    | bug fix                                |
| `security` | security fix or hardening              |
| `removed`  | removed feature                        |
| `internal` | no user-facing effect; never published |

- The file name is the entry id. It defaults to your branch name.
- `fixes: <id>` marks a fix of another entry. If both reach stable in the same
  release, stable notes leave the fix out (stable users never saw the bug);
  canary and rc notes still show it.
- Entries are never moved or archived. Rewording is fine at any time.
- Reverting a change? Delete its entry in the revert; the next prerelease lists
  it under "Reverted".

The [Changelog check](../../../.github/workflows/changelog.yml) fails a pull
request that changes the app (`apps/`, `packages/`, `patches/`,
`package.json`, `bun.lock`; not docs, CI, or the release tooling) and adds,
edits, or deletes no entry.

Notes compare the entries at two points, not the commit history, so they are
right however commits reached a branch (merge, squash, cherry-pick). A tag's
notes compare it with the previous tag of its channel: a stable release lists
the whole cycle, each canary or rc only what is new. They go to the GitHub
Release, to TestFlight as "What to Test", and the tag becomes the OTA update's
message. `bun run release` → **Preview release notes** shows what the next
canary, rc, or stable will list; **Show the notes of a release** shows a past
one.

Every menu action also runs without the menu, for CI and scripts —
`bun run release --help` lists them:

```bash
bun run release add --type fixed --message "Fixed login loop after an expired session."
bun run release check --compare-with origin/main
bun run release diff rc canary          # in the latest canary, not in an rc yet
bun run release notes 26.12.0-rc.1
bun run release build 26.12.0-rc.1 --dry-run
```

The tool only reads git: it never stages, commits, tags, fetches, or pushes.

## Starting A Release

1. **Create the tag** on the channel's branch and push it:

   ```bash
   git tag 26.12.0-rc.1 && git push origin 26.12.0-rc.1
   ```

2. **Start the build**, either way runs the same code:
   - **GitHub** — Actions → **Release** → Run workflow, and pick the tag under
     "Use workflow from".
   - **Terminal** — check out the tag, then `bun run release` → **Start a
     release build**. It shows the notes and asks before publishing anything.

     ```bash
     git checkout 26.12.0-rc.1
     bun run release
     ```

The build refuses to start unless the working tree is exactly the tag (EAS
uploads the working tree as it is), the tag is on its channel's branch on
`origin`, and it is the newest tag of its channel. It then creates or updates
the GitHub Release (a prerelease for canary and rc) and runs
`eas workflow:run .eas/workflows/build-release.yml` once per environment.

Running it again for the same tag is safe: the Release is updated, and builds
that already exist are reused.

## The Build Workflow

[build-release.yml](../.eas/workflows/build-release.yml) runs on EAS for one
environment. It never starts on its own: there is no `push` trigger.

A **fingerprint** is a hash of the app's native state — native dependencies,
config plugins, native config. It is also the runtime version an OTA update
must match.

| Change                                              | Fingerprint changes? | Delivery                  |
| --------------------------------------------------- | -------------------- | ------------------------- |
| Native code — new SDK, native module, config plugin | Yes                  | New build → store upload  |
| JS/TS, assets, values in `envs/`                    | No                   | OTA update to the channel |
| The release tag                                     | No                   | —                         |

A new build is uploaded to the stores:

| Environment      | iOS                                    | Android                                    |
| ---------------- | -------------------------------------- | ------------------------------------------ |
| `dev`, `regtest` | TestFlight                             | Internal testing                           |
| `staging`        | TestFlight                             | Closed testing (`alpha` track)             |
| `production`     | TestFlight → Submit for Review by hand | Production, as a draft to roll out by hand |

The Android tracks are the submit profiles in [`eas.json`](../eas.json). To hand
iOS builds to TestFlight groups automatically, add `internal_groups` or
`external_groups` to the `testflight_ios` job. External groups need Beta App
Review for the first build of each version.

For a gradual rollout of a native build, use phased release in App Store
Connect or a staged rollout in Play Console. For an OTA update, see
[environments.md](environments.md#update-channels).

### APP_ENV And RELEASE Outside Build Jobs

Build jobs read `APP_ENV` from their profile in `eas.json`, but nothing else
does: the workflow's `fingerprint` and `publish_update` jobs and a manual
`eas update` must be given it. Without it they read `envs/local.env` or
`envs/dev.env`, so the fingerprint never matches a build and an update targets
a runtime no build has. `RELEASE` sets the label the update shows in the app.

### Publishing An Update Manually

From `apps/mobile/`, name the environment twice — once for the config, once
for the channel:

```bash
APP_ENV=staging RELEASE=26.12.0-rc.2 eas update --channel staging --environment production --message "26.12.0-rc.2"
```

`--environment` selects the Expo environment variables the update is built
with. The build profiles set none, so store builds use `production`, and the
update must match them.

## First-Time Distribution Setup

Complete these steps in order before the first release. They are one-time per
project.

### Step 1: Link The Project To EAS

```bash
eas init
```

This creates the project on [expo.dev](https://expo.dev) and sets `EAS_PROJECT_ID`
in your config.

Then generate an [Expo access token](https://expo.dev/settings/access-tokens)
and add it as the `EXPO_TOKEN` secret in your GitHub repository settings.

### Step 2: Generate Build Credentials

**Do this before anything else touches CI.** No workflow can build the app until
signing credentials exist on EAS servers, and they are created by running a
build interactively.

Run once from `apps/mobile/` for each environment you plan to ship. The
profile sets `APP_ENV`, so no prefix is needed:

```bash
eas build --profile dev --platform ios
eas build --profile dev --platform android
```

All environments share one bundle id, so the credentials created for one serve
them all. The first build also starts the EAS build-number counters.

You will be prompted to:

- **iOS** — log in to your Apple Developer account and create or select a
  distribution certificate and provisioning profile.
- **Android** — create or supply keystore information.

The credentials are uploaded to EAS and reused by every later cloud build.

#### Build Profiles

[`eas.json`](../eas.json) layers its profiles with `extends`. The base profiles
hold the build kind; the environment profiles add only their channel and
`APP_ENV`:

| Profile      | Extends   | Purpose                                                               |
| ------------ | --------- | --------------------------------------------------------------------- |
| `base`       | —         | Shared toolchain, images, prebuild command, cache                     |
| `release`    | `base`    | Store distribution, Android App Bundle, EAS build numbers             |
| `dev`        | `release` | `APP_ENV=dev`, `dev` channel                                          |
| `regtest`    | `release` | `APP_ENV=regtest`, `regtest` channel                                  |
| `staging`    | `release` | `APP_ENV=staging`, `staging` channel                                  |
| `production` | `release` | `APP_ENV=production`, `production` channel                            |
| `adhoc`      | `release` | Ad hoc signing for installing an iOS release build without TestFlight |

`base` and `release` are building blocks: built directly, they carry no
`APP_ENV` and read `envs/local.env`.

There is no EAS profile for the development client: `bun run ios` and
`bun run android` build it locally — see
[environments.md](environments.md#local-development).

#### Installing Release Builds Without The Store

A store build's `.ipa` is signed with an App Store profile that lists no
devices, so it installs only through TestFlight or the App Store; Expo Orbit
rejects it with "Failed to verify code signature". To install an iOS release
build directly, sign it with an ad hoc profile. Register each device first
with `eas device:create`; an ad hoc profile lists only the devices registered
when it was generated.

- **Re-sign a cloud build** — reuses the built app and signs it for the
  registered devices, without rebuilding:

  ```bash
  bun run resign:ios
  ```

  The command lists the project's iOS builds to choose from and returns an
  install link. Run it again after registering a new device.

- **Build locally** — the environment comes from the shell:

  ```bash
  APP_ENV=staging bun run build:adhoc:ios
  ```

  Install the resulting `.ipa` with [Expo Orbit](https://docs.expo.dev/build/orbit/).
  Without `APP_ENV` it builds whatever `envs/local.env` holds.

Either way the build keeps the update channel of its environment and receives
its OTA updates. A new native build has to be installed again the same way.

EAS runs Prebuild itself in a clean copy of the repository, so a local
`bun run prebuild` before `eas build` is not needed.

Android has no separate variant: every release build is an `.aab`. To install
one on a device, extract a universal APK with
[bundletool](https://developer.android.com/tools/bundletool):

```bash
brew install bundletool

bundletool build-apks --bundle=build.aab --output=build.apks --mode=universal

unzip build.apks -d extracted && mv extracted/universal.apk ./app.apk
```

Such an APK is signed with the upload key, while Play installs are signed with
Play's key: one cannot update the other, so uninstall before switching.

### Step 3: Set Up Store Submission

#### iOS — App Store Connect

**3.1 Create the app.** Apple requires this manually.

1. Go to [App Store Connect](https://appstoreconnect.apple.com/).
2. **My Apps** → **+** → **New App**.
3. Fill in:
   - **Platform**: iOS
   - **Name**: your app's display name
   - **Primary Language**
   - **Bundle ID**: must match `BUNDLE_ID` in your env config
   - **SKU**: any unique identifier, e.g. `com.yourcompany.yourapp.2024`
4. **Create**.
5. Note the **Apple ID** — the numeric one under App Information → General
   Information.

**3.2 Create an App Store Connect API key.**

1. Go to [Users and Access → Integrations → App Store Connect API](https://appstoreconnect.apple.com/access/integrations/api).
2. **Generate API Key**.
3. Name it, e.g. `EAS Submit Key`.
4. Select **Admin** access — required for TestFlight.
5. **Generate**.
6. **Download the `.p8` file immediately.** It can only be downloaded once.
7. Note the **Issuer ID** at the top of the page and the **Key ID** beside the
   key name.

**3.3 Register the key with EAS.**

```bash
eas credentials
```

Select **iOS** → **App Store Connect API Key: Manage your API Key** → **Set up an
API Key for your project** → **Add a new API key**, then enter the Issuer ID, Key
ID, and the path to the `.p8` file.

#### Android — Google Play Console

**3.1 Create the app and upload the first build manually.**

> Google requires the first Android submission to go through the Play Console.
> EAS Submit can only be used for subsequent submissions. See
> [Expo's guide on first Android submission](https://github.com/expo/fyi/blob/main/first-android-submission.md).

1. Go to the [Google Play Console](https://play.google.com/console).
2. **Create app**, filling in name, language, app type, and pricing.
3. Complete the dashboard setup tasks — privacy policy, app content, store
   listing.
4. **Release** → **Testing** → **Internal testing**.
5. **Create new release** and upload the `.aab` manually.
6. When prompted about app signing, choose **"Use Google-generated key"**.
7. Complete the release and submit for review.

To obtain the `.aab`:

```bash
# Build locally, from apps/mobile/
eas build --profile dev --platform android --local

# Or list cloud builds and download the artifact from the EAS dashboard
eas build:list --platform android
```

**3.2 Set up a service account** for automated submissions, following the
[EAS Submit Android docs](https://docs.expo.dev/submit/android/), then register
it:

```bash
eas credentials
```

Select **Android** and follow the prompts for the Google Service Account Key.

## EAS In The Monorepo

The repository is a Bun workspace with the app in `apps/mobile/`. EAS treats
that directory as the project:

- Run every `eas` command from `apps/mobile/`. `eas.json`, `app.config.ts`,
  `.eas/workflows/`, `fingerprint.config.js`, `.fingerprintignore`, and the
  `eas-build-*` lifecycle hooks in `package.json` all live there.
- EAS uploads the whole repository and installs dependencies at the workspace
  root from the root `bun.lock`.
- `.easignore` is read only from the repository root, so its patterns use
  repository-root paths (`/apps/*/ios`, `apps/mobile/envs/local.env`).
- Dependencies are installed with Bun's hoisted linker (`bunfig.toml`); Expo's
  native tooling expects a flat `node_modules`.
- The workflows are started with `eas workflow:run`, so the project does not
  need to be linked to GitHub on [expo.dev](https://expo.dev). If you link it,
  set its **Base directory** to `apps/mobile`.
