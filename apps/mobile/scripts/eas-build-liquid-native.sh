#!/usr/bin/env bash
# Builds packages/liquid-native (LWK and Simplex through UniFFI) for the EAS
# build's platform. Its binaries are never committed, so every build compiles
# them from source.
#
# Runs as part of `eas-build-pre-install`: on iOS, `pod install` links the
# xcframework this produces and runs before any later hook. That is also why
# the ubrn CLI comes from npx: the workspace's node_modules do not exist yet.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
PACKAGE_DIR="$REPO_ROOT/packages/liquid-native"
PLATFORM="${EAS_BUILD_PLATFORM:?EAS_BUILD_PLATFORM must be ios or android}"

echo "=====> liquid-native: building for $PLATFORM"

# The default upload carries the submodules as they are in the working tree; a
# checkout from Git (CI, `cli.requireCommit`) leaves them empty.
if [[ ! -f "$PACKAGE_DIR/vendor/lwk/Cargo.toml" || ! -f "$PACKAGE_DIR/vendor/smplx/Cargo.toml" ]]; then
  echo "=====> liquid-native: initializing the LWK and Simplex submodules"
  git -C "$REPO_ROOT" submodule update --init packages/liquid-native/vendor/lwk packages/liquid-native/vendor/smplx
fi

if ! command -v rustup > /dev/null 2>&1; then
  echo "=====> liquid-native: installing rustup"
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs |
    sh -s -- -y --profile minimal --default-toolchain none
fi
export PATH="$HOME/.cargo/bin:$PATH"

# Installs the toolchain and targets pinned in rust/rust-toolchain.toml.
(cd "$PACKAGE_DIR/rust" && rustup toolchain install)

if [[ "$PLATFORM" == "android" ]]; then
  if ! command -v cargo-ndk > /dev/null 2>&1; then
    echo "=====> liquid-native: installing cargo-ndk"
    cargo install cargo-ndk --locked
  fi
  if [[ -z "${ANDROID_NDK_HOME:-}" ]]; then
    SDK_DIR="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
    NDK_DIR="$(ls -d "$SDK_DIR"/ndk/*/ 2> /dev/null | sort -V | tail -n 1 || true)"
    if [[ -z "$NDK_DIR" ]]; then
      echo "liquid-native: no Android NDK found under ANDROID_HOME/ndk" >&2
      exit 1
    fi
    export ANDROID_NDK_HOME="${NDK_DIR%/}"
  fi
  echo "=====> liquid-native: using the NDK at $ANDROID_NDK_HOME"
fi

UBRN_VERSION="$(node -p "require('$PACKAGE_DIR/package.json').devDependencies['uniffi-bindgen-react-native']")"

cd "$PACKAGE_DIR"
npx --yes "uniffi-bindgen-react-native@$UBRN_VERSION" build jsi2 "$PLATFORM" --and-generate --release

echo "=====> liquid-native: built for $PLATFORM"
