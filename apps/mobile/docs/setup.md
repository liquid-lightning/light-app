# Setup

Everything required to get the app building on your machine, once per developer.

The app lives in `apps/mobile/` of a Bun workspace. Install dependencies from
the repository root with `bun install`; run every other command in these guides,
including all `eas` commands, from `apps/mobile/`. The root `package.json`
proxies the everyday scripts (`start`, `ios`, `android`, `prebuild`, `doctor`)
to the app; `bun run release` (change entries, release notes, release builds)
lives there too.

## Prerequisites

- **Node.js** (>= 20.15.0)
  - [Download Node.js](https://nodejs.org/en/download/) or use a version manager like [nvm](https://github.com/nvm-sh/nvm).

- **Bun** — the package manager and script runner used throughout this repository.
  - [Install Bun](https://bun.sh/docs/installation).

- **Android Studio**
  - [Download Android Studio](https://developer.android.com/studio/install) and install the latest stable version.
  - Install the Android SDK and set up environment variables as per the [React Native environment setup guide](https://reactnative.dev/docs/environment-setup).

- **Xcode** (macOS only)
  - Install from the [Mac App Store](https://apps.apple.com/us/app/xcode/id497799835?mt=12).
  - Ensure command-line tools are installed:

    ```bash
    xcode-select --install
    ```

- **EAS CLI**

  ```bash
  npm install -g eas-cli
  ```

  See the [EAS CLI documentation](https://docs.expo.dev/eas-update/getting-started/).

- **Fastlane**

  ```bash
  sudo gem install fastlane -NV
  ```

  See the [Fastlane getting started guide](https://docs.fastlane.tools/getting-started/ios/setup/).

- **Git LFS**

  ```bash
  brew install git-lfs
  git lfs install
  ```

  See the [Git LFS website](https://git-lfs.github.com/).

- **Watchman** (macOS and Linux)

  ```bash
  brew install watchman
  ```

- **Rust** (for the wallet's native library — see [Rust Library](#rust-library))

  ```bash
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
  cargo install cargo-ndk
  ```

  The toolchain version and its iOS and Android targets are pinned in
  `packages/wallet-native/rust/rust-toolchain.toml`; rustup installs them on
  first use. Android also needs the **NDK** (Android Studio → SDK Manager → SDK
  Tools → NDK).

## Expo Account

Create an account on [Expo](https://expo.dev/) if you haven't already, then log in:

```bash
eas login
```

## Register Devices

### Android

No additional requirements.

### iOS

- Enroll in the [Apple Developer Program](https://developer.apple.com/programs/enroll/).
- Register your device with Expo:

  ```bash
  eas device:create
  ```

- Configure **Signing & Capabilities** in Xcode (optional — the CLI may prompt you to choose a signing team).
- Enable **Developer Mode** on your iOS device.

## Configure App Identifiers

Edit the defaults in [`env.ts`](../env.ts) to match your app:

```typescript
const buildTime = z.object({
  BUNDLE_ID: z.string().default('com.yourcompany.yourapp'), // iOS bundle id
  PACKAGE: z.string().default('com.yourcompany.yourapp'), // Android package name
  NAME: z.string().default('Your App'), // App display name
  SLUG: z.string().default('your-app'), // App slug
  EXPO_ACCOUNT_OWNER: z.string().default('your-expo-username'),
  EAS_PROJECT_ID: z.string().default(''), // Set after running `eas init`
  SCHEME: z.string().default('yourapp'), // Deep link scheme
})
```

## Rust Library

The wallet core — LWK, Simplex and the ember Lightning client — is Rust, exposed
to the app through UniFFI by
[`packages/wallet-native`](../../../packages/wallet-native). Its `rust/`
directory is a Cargo workspace: one UniFFI crate per area under `rust/crates/`
(`liquid`, `lightning`, `simplicity`, plus the shared `runtime`), linked into
the single `wallet_native` library by the `rust/wallet_native` crate. Its
binaries are **built from source and never committed**, so building it is a
required step.

The build needs `protoc` **3.15 or newer** on the `PATH` (or in `PROTOC`):
ember-client compiles its gRPC protos, which use proto3 `optional` fields.
Install it with `brew install protobuf`, or a release binary from
[protocolbuffers/protobuf](https://github.com/protocolbuffers/protobuf/releases);
older distribution packages are too old. The EAS script uses a suitable
`protoc` when the builder has one, and otherwise installs the official
`protoc` 31.1 release for the builder's platform (Linux x86_64, macOS arm64 or
x86_64), checks its SHA-256 and sets `PROTOC`.

```bash
git submodule update --init                       # the LWK, Simplex and ember-client sources
bun run --cwd packages/wallet-native build:ios    # ios/wallet_native.xcframework
bun run --cwd packages/wallet-native build:android # android/src/main/jniLibs
```

Run them from the repository root, for each platform you build:

- after a fresh clone, before the first `prebuild`;
- whenever `packages/wallet-native/rust` or the submodules under
  `packages/wallet-native/vendor` change.

Each build also regenerates the TypeScript bindings in
`packages/wallet-native/src/generated`. A release build takes a few minutes
the first time and much less afterwards.

EAS builds do the same on the builder: the `eas-build-pre-install` hook runs
[`scripts/eas-build-wallet-native.sh`](../scripts/eas-build-wallet-native.sh),
which installs the pinned Rust toolchain (and `cargo-ndk` on Android) and, when
needed, `protoc`, then builds the library before dependencies and pods are
installed. It compiles from
scratch on every build, which adds several minutes.

## Run The App

Build the [Rust library](#rust-library) for the platform first. Native code
must then be generated before the first run, and again whenever native
dependencies change:

```bash
bun run prebuild
```

Then start the Metro development server:

```bash
bun run start
```

And run on a connected device or emulator:

```bash
bun run ios
bun run android
```

Both `ios` and `android` scripts pass `--device`, so a simulator or device must
be available.

The app reads `envs/local.env`, or `envs/dev.env` until you create one. To
point it at another backend, copy any file in `envs/` to `envs/local.env`, edit
it, and restart Metro — see [environments.md](environments.md#local-development).

## Adding Native Dependencies

When a new dependency ships native modules:

1. **Update [`app.config.ts`](../app.config.ts)** with any config plugin or setting the
   dependency requires.
2. **Modify native code if required** — the `Podfile` for iOS, `build.gradle` for
   Android. Prefer a config plugin over editing generated projects, since
   `prebuild --clean` discards them.
3. **Regenerate and run:**

   ```bash
   bun run prebuild
   bun run ios    # or bun run android
   ```

A native dependency also changes the app's fingerprint, which means the next
release produces a new binary rather than an OTA update — see
[releasing.md](releasing.md#the-build-workflow).
