# React Native Template

A Bun workspace monorepo around a production-ready Expo app.

```text
apps/
└── mobile/          # @repo/mobile — the Expo app, its EAS config and docs
packages/
└── logger/          # @repo/logger — platform-neutral structured logging facade
```

## Quickstart

```bash
git submodule update --init                     # LWK, Simplex and ember-client sources (after a fresh clone)
bun install                                     # installs every workspace from the root bun.lock
bun run --cwd packages/wallet-native build:ios  # or build:android — required, see below
bun run prebuild                                # generate the app's native projects, install pods
bun run start                                   # Metro
bun run ios                                     # or: bun run android
```

**The Rust library is a required build step.** `packages/wallet-native` (LWK,
Simplex and the ember Lightning client through UniFFI) is compiled from source and its binaries are never
committed, so `prebuild` has nothing to link until it is built. Build it for
the platform you run: after a fresh clone, and again whenever
`packages/wallet-native/rust` or its submodules change. It needs the Rust
toolchain, plus `cargo-ndk` and the Android NDK for Android — see the
[setup guide](apps/mobile/docs/setup.md#rust-library).

Start with the app's [README](apps/mobile/README.md) and
[setup guide](apps/mobile/docs/setup.md).

## Workspaces

| Workspace                                          | Contents                                                                                                                   |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| [`apps/mobile`](apps/mobile)                       | Expo app — `app.config.ts`, `eas.json`, `.eas/workflows`, `envs/`, docs                                                    |
| [`packages/logger`](packages/logger)               | Logger contract, `createLogging`, console transport; runtime-free, Bun-tested                                              |
| [`packages/wallet-native`](packages/wallet-native) | The wallet's native library (LWK, Simplex, ember Lightning client) as a UniFFI library for React Native; built from source |
| [`packages/wallet-rpc`](packages/wallet-rpc)       | Wallet RPC wire constants and types (CAIP-25, Liquid methods)                                                              |
| [`packages/tx-manifest`](packages/tx-manifest)     | Tx Manifest parser, reviewer and planner; Bun-tested                                                                       |
| [`tools/release`](tools/release)                   | Dev tool behind `bun run release`: change entries, notes, tags, builds                                                     |

Workspace packages are consumed as TypeScript source (`"exports"` point at
`src/`), so Metro and `tsc` read them directly with no build step. Depend on one
with `"@repo/<name>": "workspace:*"`.

Dependencies are installed with Bun's **hoisted** linker
([`bunfig.toml`](bunfig.toml)): Expo's native tooling — CocoaPods autolinking,
Metro resolution, duplicate-module checks — expects a flat `node_modules`.

## EAS

EAS treats `apps/mobile/` as the project. Run every `eas` command from there;
EAS uploads the whole repository and installs from the root `bun.lock`.
[`.easignore`](.easignore) is read only from the repository root. See
[EAS In The Monorepo](apps/mobile/docs/releasing.md#eas-in-the-monorepo).

## Skills

[`.agents/skills/`](.agents/skills) holds the conventions this codebase is
written to — routing, components, file structure, state management, forms,
localization, API integration, error handling, logging, user feedback, code
quality, and change entries. They are instructions for AI coding agents, and they double as the
written style guide for the project.

`.claude/skills` is a symlink to the same directory, so the location stays
agent-agnostic.

Read the relevant skill before changing a subsystem; it usually explains why the
existing code is shaped the way it is.

## Scripts

| Script                              | Purpose                                                         |
| ----------------------------------- | --------------------------------------------------------------- |
| `bun run start` / `ios` / `android` | Proxied to `apps/mobile`                                        |
| `bun run storybook`                 | Proxied to `apps/mobile`                                        |
| `bun run prebuild` / `doctor`       | Proxied to `apps/mobile`                                        |
| `bun run release`                   | Menu: change entries, release notes, next tags, release builds  |
| `bun run typecheck`                 | `tsc --noEmit` in every workspace                               |
| `bun run lint`                      | Type-aware `oxlint` (`lint:fix` to autofix), then locale checks |
| `bun run format`                    | `oxfmt --check` (`format:fix` to write)                         |
| `bun run test`                      | Every workspace's tests                                         |
| `bun run cleanup`                   | Delete all `node_modules`, the lockfile, and native projects    |

`lefthook` runs lint and typecheck on commit and formats staged files.
