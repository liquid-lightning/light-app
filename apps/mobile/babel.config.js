module.exports = api => {
  api.cache(true)
  return {
    presets: [
      [
        'babel-preset-expo',
        {
          jsxRuntime: 'automatic',
        },
      ],
    ],
    plugins: [
      // Compiles `"use gpu"` functions to WGSL. Without it they reach the
      // runtime as plain JavaScript and TypeGPU cannot generate shaders.
      'unplugin-typegpu/babel',
      [
        'babel-plugin-inline-import',
        {
          extensions: ['.sql'],
        },
      ],
      // NOTE: react-native-worklets/plugin must be the LAST plugin (Reanimated 4 requirement).
      [
        'react-native-worklets/plugin',
        {
          processNestedWorklets: true,
          // Bundle Mode loads whole modules on worklet runtimes: a kit scene
          // file runs on the scene worker with its shaders, and three.js runs
          // on its own runtime (see `src/core/three/runtime.ts`).
          bundleMode: true,
          // A name a worklet uses without declaring it is read from the runtime
          // the worklet runs on, not copied from the JS thread. TypeGPU Kit's
          // setup asks for it: its worklets read `navigator.gpu` and the
          // WebGPU constants that `installWebGPU()` puts on each runtime.
          strictGlobal: true,
          // Forwards these imports into worklet runtimes instead of
          // closure-capturing them by value. Since worklets 0.14 a name matches
          // only the exact import specifier: `typegpu` does not cover
          // `typegpu/data`, and `three` does not cover `three/webgpu` or an
          // addon file. Every specifier a worklet imports from must be listed,
          // or its bindings are captured as JS-thread functions and the first
          // call on the runtime aborts the app. Scene files are not worklets:
          // they load on the worker whole, so their own imports need no entry.
          importForwarding: {
            moduleNames: [
              'typegpu',
              '@typegpu/noise',
              '@typegpu/color',
              '@typegpu/kit',
              'three',
              'three/webgpu',
              'three/tsl',
              'three/addons/geometries/RoundedBoxGeometry.js',
            ],
            // By file or folder name. Kit's own files import each other by
            // relative path inside its worklets; each effect's
            // `scene.worklet.ts` imports its `./scene` from the wrapper that
            // `useGpuScene` hosts, so the worker loads the scene file itself.
            relativePaths: ['@typegpu/kit', 'scene.worklet.ts'],
          },
        },
      ],
    ],
  }
}
