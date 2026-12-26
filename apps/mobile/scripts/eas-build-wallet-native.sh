#!/usr/bin/env bash
# Builds packages/wallet-native (LWK, Simplex and the ember Lightning client
# through UniFFI) for the EAS build's platform. Its binaries are never
# committed, so every build compiles them from source.
#
# Runs as part of `eas-build-pre-install`: on iOS, `pod install` links the
# xcframework this produces and runs before any later hook. That is also why
# the ubrn CLI comes from npx: the workspace's node_modules do not exist yet.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
PACKAGE_DIR="$REPO_ROOT/packages/wallet-native"
PLATFORM="${EAS_BUILD_PLATFORM:?EAS_BUILD_PLATFORM must be ios or android}"

echo "=====> wallet-native: building for $PLATFORM"

# The default upload carries the submodules as they are in the working tree; a
# checkout from Git (CI, `cli.requireCommit`) leaves them empty.
if [[ ! -f "$PACKAGE_DIR/vendor/lwk/Cargo.toml" || ! -f "$PACKAGE_DIR/vendor/smplx/Cargo.toml" || ! -f "$PACKAGE_DIR/vendor/ember-client/Cargo.toml" ]]; then
  echo "=====> wallet-native: initializing the LWK, Simplex and ember-client submodules"
  git -C "$REPO_ROOT" submodule update --init packages/wallet-native/vendor/lwk packages/wallet-native/vendor/smplx packages/wallet-native/vendor/ember-client
fi

# ember-client's build script compiles its gRPC protos with protoc. Their
# proto3 `optional` fields need protoc 3.15 or newer, which many distribution
# packages are not, so a pinned official release is installed when needed.
PROTOC_VERSION="31.1"

protoc_is_recent() {
  local version major minor
  version="$("$1" --version 2> /dev/null | awk '{print $2}')" || return 1
  major="${version%%.*}"
  minor="${version#*.}"
  minor="${minor%%.*}"
  [[ "$major" =~ ^[0-9]+$ && "$minor" =~ ^[0-9]+$ ]] || return 1
  ((major > 3 || (major == 3 && minor >= 15)))
}

if [[ -n "${PROTOC:-}" ]] && protoc_is_recent "$PROTOC"; then
  :
elif command -v protoc > /dev/null 2>&1 && protoc_is_recent "$(command -v protoc)"; then
  PROTOC="$(command -v protoc)"
else
  case "$(uname -s)-$(uname -m)" in
    Linux-x86_64)
      PROTOC_ASSET="linux-x86_64"
      PROTOC_SHA256="96553041f1a91ea0efee963cb16f462f5985b4d65365f3907414c360044d8065"
      ;;
    Darwin-arm64)
      PROTOC_ASSET="osx-aarch_64"
      PROTOC_SHA256="4aeea0a34b0992847b03a8489a8dbedf3746de01109b74cc2ce9b6888a901ed9"
      ;;
    Darwin-x86_64)
      PROTOC_ASSET="osx-x86_64"
      PROTOC_SHA256="485e87088b18614c25a99b1c0627918b3ff5b9fde54922fb1c920159fab7ba29"
      ;;
    *)
      echo "wallet-native: no pinned protoc for $(uname -s)-$(uname -m)" >&2
      exit 1
      ;;
  esac
  echo "=====> wallet-native: installing protoc $PROTOC_VERSION ($PROTOC_ASSET)"
  PROTOC_DIR="$(mktemp -d)"
  PROTOC_ZIP="$PROTOC_DIR/protoc.zip"
  curl --proto '=https' --tlsv1.2 -sSfL --retry 3 -o "$PROTOC_ZIP" \
    "https://github.com/protocolbuffers/protobuf/releases/download/v$PROTOC_VERSION/protoc-$PROTOC_VERSION-$PROTOC_ASSET.zip"
  if command -v sha256sum > /dev/null 2>&1; then
    echo "$PROTOC_SHA256  $PROTOC_ZIP" | sha256sum -c -
  else
    echo "$PROTOC_SHA256  $PROTOC_ZIP" | shasum -a 256 -c -
  fi
  unzip -q "$PROTOC_ZIP" -d "$PROTOC_DIR"
  PROTOC="$PROTOC_DIR/bin/protoc"
fi
export PROTOC
echo "=====> wallet-native: using $("$PROTOC" --version) at $PROTOC"

if ! command -v rustup > /dev/null 2>&1; then
  echo "=====> wallet-native: installing rustup"
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs |
    sh -s -- -y --profile minimal --default-toolchain none
fi
export PATH="$HOME/.cargo/bin:$PATH"

# Installs the toolchain and targets pinned in rust/rust-toolchain.toml.
(cd "$PACKAGE_DIR/rust" && rustup toolchain install)
# The pin applies only inside rust/, while cargo-ndk and the ubrn CLI are compiled
# outside it, and the builder has no default toolchain.
RUSTUP_TOOLCHAIN="$(sed -nE 's/^channel = "(.+)"$/\1/p' "$PACKAGE_DIR/rust/rust-toolchain.toml")"
export RUSTUP_TOOLCHAIN

if [[ "$PLATFORM" == "android" ]]; then
  if ! command -v cargo-ndk > /dev/null 2>&1; then
    echo "=====> wallet-native: installing cargo-ndk"
    cargo install cargo-ndk --locked
  fi
  if [[ -z "${ANDROID_NDK_HOME:-}" ]]; then
    SDK_DIR="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
    NDK_DIR="$(ls -d "$SDK_DIR"/ndk/*/ 2> /dev/null | sort -V | tail -n 1 || true)"
    if [[ -z "$NDK_DIR" ]]; then
      echo "wallet-native: no Android NDK found under ANDROID_HOME/ndk" >&2
      exit 1
    fi
    export ANDROID_NDK_HOME="${NDK_DIR%/}"
  fi
  echo "=====> wallet-native: using the NDK at $ANDROID_NDK_HOME"
fi

UBRN_VERSION="$(node -p "require('$PACKAGE_DIR/package.json').devDependencies['uniffi-bindgen-react-native']")"

UBRN_ARGS=(build jsi2 "$PLATFORM" --and-generate --release)
# No EAS profile builds for the simulator, so its half of the library is not compiled.
if [[ "$PLATFORM" == "ios" ]]; then
  UBRN_ARGS+=(--no-sim)
fi

cd "$PACKAGE_DIR"
npx --yes "uniffi-bindgen-react-native@$UBRN_VERSION" "${UBRN_ARGS[@]}"

echo "=====> wallet-native: built for $PLATFORM"
