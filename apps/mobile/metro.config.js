// Learn more https://docs.expo.io/guides/customizing-metro
const fs = require('node:fs')
const path = require('node:path')

const { createChannelServer } = require('@storybook/react-native/node')
const { withStorybook } = require('@storybook/react-native/withStorybook')
const { getDefaultConfig } = require('expo/metro-config')
const { getBundleModeMetroConfig } = require('react-native-worklets/bundleMode')
const { withUniwindConfig } = require('uniwind/metro')
const { wrapWithReanimatedMetroConfig } = require('react-native-reanimated/metro-config')

/**
 * @param {import('expo/metro-config').MetroConfig} config
 * @returns {import('expo/metro-config').MetroConfig}
 */
const withSqlFiles = config => {
  config.resolver.sourceExts = [...config.resolver.sourceExts, 'sql']

  return config
}

// Compose as a single chain over the Expo default config (uniwind outermost) rather than
// merging independently-derived copies. The wrappers mutate config in place, so a clean
// pipeline avoids relying on mergeConfig precedence.
let config = getDefaultConfig(__dirname)
config = withSqlFiles(config)
config = wrapWithReanimatedMetroConfig(config)

// Uniwind must wrap the config BEFORE Bundle Mode so Bundle Mode's resolver sits
// outside it, then the guard below sits outside both.
config = withUniwindConfig(config, {
  cssEntryFile: './global.css',
  dtsFile: './src/uniwind-types.d.ts',
})
config = getBundleModeMetroConfig(config)

// In Bundle Mode the worklets Babel plugin writes each worklet to
// `react-native-worklets/.worklets/<hash>.js` as a side effect of transforming
// the file that defines it. Metro's transform cache is keyed by the
// project-relative path and file contents and lives in `$TMPDIR/metro-cache`,
// shared by every checkout — including the temporary copy `eas build --local`
// works in, and a fresh install that emptied `.worklets`. A cache hit skips the
// transform, the generated file is never written, and bundling fails with
// ENOENT. A hit whose worklet files are missing is therefore treated as a miss.
// See software-mansion/react-native-reanimated#9215.
const WORKLET_SPECIFIER = 'react-native-worklets/.worklets/'
const workletsDir = path.join(
  path.dirname(require.resolve('react-native-worklets/package.json')),
  '.worklets',
)

if (!Array.isArray(config.cacheStores)) {
  throw new Error(
    'metro.config.js: expected cacheStores to be an array; update the worklets cache guard',
  )
}

config.cacheStores = config.cacheStores.map(store => ({
  name: store.name ?? store.constructor.name,
  async get(key) {
    const cached = await store.get(key)
    // Expo's cache-vary layer may store a registry record wrapping the transform.
    const transform = cached?.expoVaryHead === undefined ? cached : cached.value
    const missingWorkletFile = transform?.dependencies?.some(
      dependency =>
        dependency.name.startsWith(WORKLET_SPECIFIER) &&
        !fs.existsSync(path.join(workletsDir, dependency.name.slice(WORKLET_SPECIFIER.length))),
    )
    return missingWorkletFile ? null : cached
  },
  set: (key, value) => store.set(key, value),
  clear: () => store.clear(),
}))

// Bundle Mode redirects every `react-native` import to its own shim, whose
// `require('react-native')` re-enters resolution — where uniwind rewrites it to
// `uniwind/components`, whose ~100 getters each require `react-native` again.
// That cycle blows the stack at startup.
//
// Uniwind's own internal carve-out cannot break it: it returns the wrapped
// resolver's resolution, which is already the shim. The fix has to return a
// terminal real-React-Native file path for requests originating inside uniwind.
// See software-mansion/react-native-reanimated#9817.
const uniwindDir = path.dirname(require.resolve('uniwind/package.json')) + path.sep
const realReactNativePath = require.resolve('react-native')
// three.js ships a WebGL build as `three` and a WebGPU build as `three/webgpu`.
// React Native only has WebGPU, and `three/addons/*` import bare `three`, so
// both names must resolve to the one WebGPU module instance — otherwise addons
// pull in a second, WebGL-only copy of three.
const threeWebGPUPath = require.resolve('three/webgpu')
// In a Storybook run (`bun run storybook`) the device's storage, biometrics and camera
// are in-memory doubles: a story sets local auth, settings and what the camera sees as it
// needs, and nothing reads or writes what the wallet keeps on the device.
const isStorybook = process.env.STORYBOOK_ENABLED === 'true'
const storybookDoublesDir = path.resolve(__dirname, 'src/storybook/doubles')
const storybookDoubles = {
  'expo-local-authentication': path.join(storybookDoublesDir, 'expo-local-authentication.ts'),
  'expo-secure-store': path.join(storybookDoublesDir, 'expo-secure-store.ts'),
  'react-native-mmkv': path.join(storybookDoublesDir, 'react-native-mmkv.ts'),
  'react-native-vision-camera': path.join(storybookDoublesDir, 'react-native-vision-camera.tsx'),
}
// The app's own list of known assets, with a token on more networks than the wallet has yet. Only
// the family that reads the list gets the double, which reads the list itself.
const liquidFamilyDir = path.resolve(__dirname, 'src/common/chain-families/liquid') + path.sep
const knownAssetsDouble = path.join(storybookDoublesDir, 'known-liquid-assets.ts')
const wrappedResolveRequest = config.resolver.resolveRequest

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    moduleName === 'react-native' &&
    typeof context.originModulePath === 'string' &&
    context.originModulePath.startsWith(uniwindDir)
  ) {
    return { type: 'sourceFile', filePath: realReactNativePath }
  }

  if (moduleName === 'three' || moduleName === 'three/webgpu') {
    return { type: 'sourceFile', filePath: threeWebGPUPath }
  }

  if (
    isStorybook &&
    moduleName === './known-assets' &&
    context.originModulePath.startsWith(liquidFamilyDir)
  ) {
    return { type: 'sourceFile', filePath: knownAssetsDouble }
  }

  if (isStorybook && Object.hasOwn(storybookDoubles, moduleName)) {
    return { type: 'sourceFile', filePath: storybookDoubles[moduleName] }
  }

  return (wrappedResolveRequest || context.resolveRequest)(context, moduleName, platform)
}

// With `STORYBOOK_ENABLED=true` the app's entry is swapped for Storybook's
// (`.rnstorybook/index.tsx`); without it the config passes through untouched
// and no Storybook code is bundled. Prop docs need the TypeScript compiler API,
// which TypeScript 7 no longer ships, hence no `docTools`. The WebSocket channel
// on port 7007 lets a script on the computer switch stories; the app finds its
// host at runtime (`.rnstorybook/index.tsx`), so the generated
// `storybook.requires.ts` names no machine's address.
const storybookConfigPath = path.resolve(__dirname, '.rnstorybook')

module.exports = withStorybook(config, {
  configPath: storybookConfigPath,
  docTools: false,
  websockets: { port: 7007 },
})

// The screenshot run (`bun run storybook:capture`) has a channel of its own, so a
// Storybook open at the same time neither gets its story selections nor sends it
// renders. That run turns the channel above off (`STORYBOOK_SERVER=false`) and the
// app connects here instead (`.rnstorybook/index.tsx`); the generated file keeps
// naming port 7007.
if (process.env.STORYBOOK_CAPTURE === 'true') {
  createChannelServer({
    port: require('./.rnstorybook/capture-channel.json').port,
    configPath: storybookConfigPath,
  })
}
