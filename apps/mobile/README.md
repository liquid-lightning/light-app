# @repo/mobile

The Expo React Native app: multi-environment builds, automated CI/CD through EAS
Workflows, and a release flow that reaches TestFlight and Google Play from a
tag.

Expo SDK 58 · React Native 0.88 · React 19

## Quickstart

```bash
git submodule update --init                     # from the repository root, after a fresh clone
bun install                                     # from the repository root
bun run --cwd packages/wallet-native build:ios  # required: the Rust library, or build:android
cd apps/mobile
bun run prebuild     # generate native projects, install pods
bun run start        # Metro
bun run ios          # or: bun run android
```

The Rust library step is not optional: its binaries are built from source and
never committed. Rebuild it whenever `packages/wallet-native/rust` or its
submodules change — see [docs/setup.md](docs/setup.md#rust-library).

First time on this machine, or setting the template up for your own app, start
with [docs/setup.md](docs/setup.md) — it covers the toolchain, device
registration, and the identifiers in [`env.ts`](env.ts) you need to change.

## Documentation

| Guide                                         | Contents                                                                           |
| --------------------------------------------- | ---------------------------------------------------------------------------------- |
| [setup.md](docs/setup.md)                     | Toolchain, Expo account, device registration, app identifiers, native dependencies |
| [environments.md](docs/environments.md)       | `APP_ENV`, `.env` files, Zod validation, update channels                           |
| [releasing.md](docs/releasing.md)             | Versioning, store credentials, EAS in the monorepo, the release flow, fingerprints |
| [troubleshooting.md](docs/troubleshooting.md) | Build failures, clean rebuilds, debugging                                          |

## Stack

| Concern      | Choice                                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| Navigation   | `expo-router` — filesystem routes, typed routes enabled                                                         |
| Styling      | `uniwind` (Tailwind for React Native) + `tailwind-variants`, `cva`                                              |
| Components   | `heroui-native`, with `@rn-primitives/*` for behaviour-only parts                                               |
| Server state | TanStack Query, with TanStack Pacer for rate control                                                            |
| Client state | Zustand                                                                                                         |
| Forms        | `react-hook-form` + Zod                                                                                         |
| Localization | `i18next` / `react-i18next`, source text as keys                                                                |
| Logging      | `@repo/logger` facade, composed with console and native-file transports in `src/core/logging`                   |
| Storage      | `react-native-mmkv`, `expo-secure-store` for secrets                                                            |
| Crypto       | `@noble/*`, `react-native-quick-crypto`, `ethers`                                                               |
| GPU          | `react-native-skia`, `react-native-webgpu`, `typegpu` + `@typegpu/kit`, `three` — see the `gpu-rendering` skill |
| Animation    | `react-native-reanimated` 4 with worklets                                                                       |
| Release      | CalVer tag → GitHub Release with notes from `.changelog/entries` → EAS Workflow per environment                 |

## Project Structure

```text
src/
├── app/            # route tree — URL shape only; route files re-export screens
├── app-screens/    # screen implementations, mirroring the route tree
├── ui/             # reusable primitives; depends on nothing outside itself
├── common/         # shared business components
├── core/           # crypto, gpu, localization, logging, storage, error handling
├── api/            # HTTP client and API modules
├── store/          # Zustand stores
├── theme/          # styling utilities
└── helpers/        # pure utilities
```

`src/app/` and `src/app-screens/` are two mirrored trees. The route tree owns
URLs and nothing else — a route file contains a re-export, a `_layout.tsx`, or a
framework hook such as `+not-found.tsx`. Implementations live in
`src/app-screens/`, where directories can be named after what they render
instead of after URL syntax:

```text
src/app/(local-auth)/set-passcode.tsx   →   src/app-screens/local-auth/screens/SetPasscode/
```

Components are placed at the narrowest boundary containing all of their
consumers, so a component used by one screen lives in that screen's
`components/`, not in a shared folder.

## Scripts

Run from `apps/mobile/`. Lint, format, and the whole-workspace typecheck run
from the repository root.

| Script                          | Purpose                                            |
| ------------------------------- | -------------------------------------------------- |
| `bun run prebuild`              | Regenerate native projects and install pods        |
| `bun run start`                 | Metro, with cache cleared                          |
| `bun run storybook`             | Metro for Storybook: the dev client opens on it    |
| `bun run storybook:capture`     | Storybook for the screenshot run                   |
| `bun run storybook:screenshots` | Screenshots every story on an iOS Simulator        |
| `bun run ios` / `android`       | Build and run on a connected device                |
| `bun run typecheck`             | Generate typed routes, then `tsc --noEmit`         |
| `bun run lint:i18n`             | Locale parity and placeholder checks               |
| `bun run test`                  | Jest — installed and wired, but no tests exist yet |
| `bun run doctor`                | `expo-doctor` dependency diagnosis                 |

`bun run storybook` sets `STORYBOOK_ENABLED`: Metro bundles Storybook in place of
the app's entry, and the installed dev client opens on it. Each page has its
stories beside it (`index.stories.tsx`); a story opens the real app at the page's
URL, with every layout, header and tab, its queries reading a cache the story
fills and its device storage in memory (`src/storybook/`). Nothing reaches the
wallet core or the device's storage. Without the variable, and in every release
build, no Storybook code is bundled.

To screenshot every story, start `bun run storybook:capture` (Storybook without
its fullscreen button), boot one iPhone simulator with the dev client installed
(`bunx expo run:ios --device "iPhone 18 Pro" --no-bundler` builds and installs
it), then run `bun run storybook:screenshots`. It launches the dev client on
Storybook, shows each story over a Storybook channel of its own (port 7008, apart
from `bun run storybook`'s), screenshots it once it is drawn, scrolls it to its end with
[agent-device](https://agent-device.dev), and writes the screenshots and a
`manifest.json` to `tmp/screens/` at the repository root. The screen is read from
the simulator's framebuffer (`scripts/capture-framebuffer.m`, compiled on first use);
an Xcode that does not let it be read falls back to the slower `simctl`. States a story reaches
only through input (a shown phrase, a wrong passcode) are captured too, as
`<story id>--<state>`, from the steps in `scripts/capture-states.ts`.
`--story <text>` (repeatable) narrows the run, `--appearance light|dark|both` sets the
simulator's (`both` takes each screen in the two, into `light/` and `dark/`), and
`--out` into an earlier run's directory replaces only what is captured again. The
capture Storybook runs without React's development mode, which draws screens twice
as slowly, and does not pick up edits: restart it after changing the app.

`bun run app-map` at the repository root opens the app map (`tools/app-map`):
the route tree of `src/app` laid out top-down, each screen showing the
screenshots of its page's stories. Its data is committed in
`tools/app-map/public/data`; after a capture run, `bun run app-map:data`
rebuilds it from the latest run in `tmp/screens/`.

Local development reads `envs/local.env`; builds for `dev`, `regtest`,
`staging`, and `production` go through EAS profiles — see
[docs/environments.md](docs/environments.md). Releases are started from the
repository root with `bun run release` — see
[docs/releasing.md](docs/releasing.md#starting-a-release).
