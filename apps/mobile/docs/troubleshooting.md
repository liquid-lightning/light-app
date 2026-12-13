# Troubleshooting

## `xcodebuild` exited with error code 65

```text
CommandError: Failed to build iOS project. "xcodebuild" exited with error code 65.
```

Usually caused by adding a dependency without regenerating native code, leaving
stale pods or derived data behind.

1. Clear Xcode derived data:

   ```bash
   rm -rf ~/Library/Developer/Xcode/DerivedData
   ```

2. Remove installed packages and generated native projects, from the
   repository root:

   ```bash
   bun run cleanup
   bun install
   ```

3. Regenerate native code and install pods:

   ```bash
   bun run prebuild
   ```

4. Run the app:

   ```bash
   bun run ios
   ```

As one command, from the repository root:

```bash
rm -rf ~/Library/Developer/Xcode/DerivedData && bun run cleanup && bun install && bun run prebuild && bun run ios
```

`bun run cleanup` deletes every workspace's `node_modules`, `bun.lock`, and the
app's `ios`, `android`, and `.expo`. Deleting the lockfile re-resolves every
dependency, so do it only when a targeted `prebuild` has already failed.

## `Error: spawn ./gradlew EACCES`

The Gradle wrapper lost its execute bit:

```bash
chmod +x android/gradlew
```

## `Dawn version mismatch`

`react-native-skia` v3 and `react-native-webgpu` link one shared copy of Dawn,
downloaded at build time from the binaries release named in each package's
`binaries.json`, and the native build fails when the two name different
releases. Both are pinned to exact versions in `package.json` for this reason:
upgrade them together, to a pair that names the same binaries release (see the
[compatibility table](https://wcandillon.github.io/react-native-webgpu/docs/integrations/react-native-skia#compatibility)).
Check an installed pair with:

```bash
node -p "require('react-native-skia/binaries.json').tag"
node -p "require('react-native-webgpu/binaries.json').tag"
```

Both must print the same tag.

## Missing Or Invalid Environment Variables

```text
❌ Invalid environment variables: …
❌ Fix the values in …/envs/{environment}.env.
```

[`env.ts`](../env.ts) validates every variable with Zod at build time. The
message names the file to fix. If the variable is present and the error
persists, Metro is serving a cached config — restart it with `bun run start`,
which passes `--clear`.

## Debugging Tips

- **Build logs** — open the generated project in Xcode (`bun run xcode`) for iOS
  build detail, or use Android Studio's logcat for Android.
- **Clean the Android build:**

  ```bash
  cd android && ./gradlew clean
  ```

- **Check the toolchain** — `bun run doctor` runs `expo-doctor`, which reports
  dependency versions that do not match the installed Expo SDK.
- **Native changes need a rebuild** — editing a config plugin or adding a native
  module has no effect until `bun run prebuild` regenerates the projects.
