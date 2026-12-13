# Sources

Where every claim in this skill comes from. Re-check these before relying on
a version-sensitive detail; the stack moves fast. Versions verified against:
react-native-skia 3.0.3, react-native-webgpu 0.10.5 (Dawn `chrome-m154`),
three 0.186.1, react-native-worklets 0.10.1, react-native-reanimated 4.5.1,
Expo SDK 57 / React Native 0.86, iPhone 16 Pro. Typechecked against
react-native-skia 3.14.0 and react-native-webgpu 0.28.0 (Dawn binaries release
158.1.0), worklets 0.14 / Reanimated 4.8; device measurements not repeated.

## Contents
- Official documentation
- Library source files (installed in `node_modules`)
- Issues and pull requests
- Example apps
- Community guides
- Measurements made in this repository

## Official documentation

| Source | What it establishes |
|---|---|
| [Skia — WebGPU](https://wcandillon.github.io/react-native-skia/docs/webgpu) | Shared device via `importDevice(Skia.getNativeDevice())`; the three interop APIs; lifetime rules (dispose Skia objects before `texture.destroy()`, `flush()` before sampling, adopt once); three.js-in-Skia and Skia-as-texture recipes; "Use a device of your own when you want your GPU work isolated from Skia's command queue". |
| [Skia — Canvas overview](https://wcandillon.github.io/react-native-skia/docs/canvas/overview) | v3 frame pipeline: JS records per commit, UI thread only writes animated values, native pool replays, present on vsync; "A canvas without animation values is drawn once". |
| [Skia — Graphite View](https://wcandillon.github.io/react-native-skia/docs/canvas/graphite) | Record on any runtime, present on the main thread at the display link; one open recording per view; recordings "never dropped"; producer clears; GPU-backed images drawable from any runtime. |
| [Skia — Rendering modes](https://wcandillon.github.io/react-native-skia/docs/canvas/rendering-modes) | Retained mode ("virtually zero FFI-cost") vs immediate mode (Picture API). |
| [Skia — Migration to v3](https://wcandillon.github.io/react-native-skia/docs/getting-started/migration) | Package rename, requirements (RN ≥ 0.79 New Arch, React 19, Android API 26 Vulkan), removed props, off-thread rendering. |
| [Skia — Animations / Textures / Hooks](https://wcandillon.github.io/react-native-skia/docs/animations/animations) | Pass shared values as props; texture hooks; `useClock`. |
| [RN WebGPU — Getting started](https://wcandillon.github.io/react-native-webgpu/docs/) | `context.present()` is required on React Native. |
| [RN WebGPU — Canvas](https://wcandillon.github.io/react-native-webgpu/docs/getting-started/canvas) | `present()` runs synchronously on the calling thread, on every runtime; drawing buffer not scaled to pixel ratio by default; transparency (premultiplied `alphaMode`; Android `TextureView` is translucent by default, `android.opaque` declares otherwise). |
| [RN WebGPU — three.js](https://wcandillon.github.io/react-native-webgpu/docs/integrations/three-js) | Import `three/webgpu`; alias bare `three` for addons; TextDecoder polyfill; pass `device`; never `configure()` yourself; `await renderer.init()` when driving frames; `setAnimationLoop(null)` + `dispose()`; asset loading via `Image.resolveAssetSource`; ship `.glb`. |
| [RN WebGPU — Worklets](https://wcandillon.github.io/react-native-webgpu/docs/integrations/worklets) | `installWebGPU()` per runtime; implicit device synchronization is "coarse-grained locking, not a license for arbitrary concurrency"; never share an encoder across threads; one context per runtime. |
| [RN WebGPU — Native APIs](https://wcandillon.github.io/react-native-webgpu/docs/getting-started/native-api) | `device.lost`/`uncapturederror` only on the main JS runtime; `importDevice` soundness (same Dawn build). |
| [RN WebGPU — React Native Skia](https://wcandillon.github.io/react-native-webgpu/docs/integrations/react-native-skia) | Dawn tag must match; Graphite submits concurrently and Dawn synchronizes access. |
| [RN WebGPU — React Three Fiber](https://wcandillon.github.io/react-native-webgpu/docs/integrations/react-three-fiber) | Patch R3F's `react-native` entry; `await gl.init()`; wrap `gl.render` to `present()`; `dpr: 1`. |
| [three.js — WebGPURenderer manual](https://github.com/mrdoob/three.js/blob/dev/manual/pages/webgpurenderer.html) | Async init; "still in an experimental state"; no `ShaderMaterial`/`EffectComposer`. |
| [three.js — Renderer docs](https://threejs.org/docs/pages/Renderer.html), [WebGPURenderer docs](https://threejs.org/docs/pages/WebGPURenderer.html) | `compileAsync`, `antialias` = 4× MSAA, `outputBufferType`, `currentSamples` = 0 with an output target. |
| [three.js — Rendering on demand](https://github.com/mrdoob/three.js/blob/dev/manual/pages/rendering-on-demand.html) | Render only when something changes. |
| [Worklets — createWorkletRuntime](https://docs.swmansion.com/react-native-worklets/docs/threading/createWorkletRuntime) | `animationQueuePollingRate` defaults to 16 ms; worker runtimes only have `performance.now` and `console`. |
| [Worklets — Bundle Mode](https://docs.swmansion.com/react-native-worklets/docs/bundleMode/) | Worklets get the whole bundle; `importForwarding`. |
| [Reanimated — performance](https://docs.swmansion.com/react-native-reanimated/docs/guides/performance/) | Static feature flags for scroll performance. |
| [Apple — ProMotion](https://developer.apple.com/documentation/quartzcore/optimizing-iphone-and-ipad-apps-to-support-promotion-displays) | `CADisableMinimumFrameDurationOnPhone` for >60 Hz on iPhone. |

## Library source files

| File | Fact |
|---|---|
| `react-native-skia/cpp/api/JsiSkImage.h` (`getMemoryPressure`) | A texture-backed `SkImage` reports its full `textureSize()`, even a zero-copy wrap. |
| `react-native-skia/cpp/jsi/NativeObject.h` | One JS wrapper per runtime; each charges external memory to its own runtime's GC. |
| `react-native-skia/cpp/api/JsiSkNativeObjects.h` (`dispose`) | `dispose()` clears the charge only on the wrapper it is called on. |
| `react-native-skia/cpp/rnskia/RNSkGraphiteProducer.h` | A `<Canvas>` has at most one job in flight and one recording waiting: never redraws more than once per vsync. |
| `react-native-skia/cpp/rnskia/RNSkGraphiteTarget.h`, `src/skia/types/Graphite.ts` | `SkiaGraphiteView.submit()` never drops a recording; `pendingFrames` is the caller's back-pressure signal (budget 2). |
| `react-native-skia/cpp/rnskia/RNDawnContext.h` | One global `DawnContext` mutex for every Skia submit and present; a thread-local recorder per thread. |
| `react-native-skia/src/external/reanimated/interpolators.ts` | `useClock` is an always-on `useFrameCallback`. |
| `react-native-skia/apple/RNSkApplePlatformContext.h` | Pixel density fixed at `UIScreen.mainScreen.scale`. |
| `react-native-skia/src/renderer/Canvas.tsx` (types) | `useCanvasSize()` returns `{ size, onLayout }` for the canvas's `onLayout`; `CanvasRef.size` reads it synchronously. |
| `react-native-webgpu/cpp/rnwgpu/SurfaceRegistry.h` | `presentMode` forced to Fifo; `presentFrame` waits in `WaitForCommandsToBeScheduled` on Apple. |
| `react-native-webgpu/cpp/rnwgpu/RNWebGPUManager.cpp` | `GPU*` interface objects installed on the main runtime only. |
| `react-native-webgpu/src/install.ts` | `installWebGPU()` installs `navigator.gpu`, the flag constants and the WebGPU constructors (for `instanceof`). |
| `react-native-webgpu/src/external/reanimated/registerWebGPUForReanimated.ts` | "WebGPU" serializer; since 0.14 its predicate checks the native state's type and rejects Skia objects. |
| `react-native-webgpu/cpp/rnwgpu/api/GPUQueue.cpp` | `drawElementImageToTexture`: 8-bit RGBA/BGRA destination with `COPY_DST`, `origin.z` picks the array layer, `size` scales, unpremultiplied unless `premultipliedAlpha`. |
| `three/src/renderers/common/Animation.js` | The internal loop reads `self` at construction and re-requests a frame forever until `dispose()`. |
| `three/src/renderers/common/Renderer.js` | Output conversion pass when `outputColorSpace`/tone mapping differ from working space; defaults `alpha: true`, `antialias: false`, `outputBufferType: HalfFloatType`; `render()` throws before init. |
| `three/src/renderers/webgpu/WebGPUBackend.js` | Unguarded `instanceof GPURenderBundleEncoder` per draw. |
| `react-native-worklets/src/runLoop/workletRuntime/requestAnimationFramePolyfill.ts` | Worker-runtime `requestAnimationFrame` is a `setTimeout`. |
| `react-native-worklets/src/runtimes.native.ts` | `scheduleOnRuntime` serializes the worklet and its arguments; initializer runs after the event loop is set up. |
| `@typegpu/react/react-native/use-frame.js` (removed dependency; measured before removal) | `useFrame`: one `requestAnimationFrame` loop per hook on the UI runtime; no option for another runtime. Why the app never used it for drawing. |
| `@typegpu/kit` 0.1.1 (`native/react`, `native/runtimes`; usage in `.agents/skills/typegpu-kit`) | `useScene`: vsync relay to the worker, AppState pause, resize without restart, `maxPixelRatio` cap, JS-thread device error watch, present only after a frame took the canvas texture, teardown after the in-flight frame, `send`/`run` with the `Stage`; `worker()` makes a runtime per call. |
| `react-native-skia/src/skia/types/Skia.ts` (`SkGpuInfo`) | Skia replaces a lost device itself; `Skia.gpu.lost` is per device. |

## Issues and pull requests

| Link | Relevance |
|---|---|
| [webgpu#445](https://github.com/wcandillon/react-native-webgpu/issues/445) | Hermes OOM across three.js remounts; fixes split between RN WebGPU 0.8.3 and three PRs [#34327](https://github.com/mrdoob/three.js/pull/34327) (in r186) and [#34368](https://github.com/mrdoob/three.js/pull/34368) (r187, uses `FinalizationRegistry`). |
| [webgpu#486](https://github.com/wcandillon/react-native-webgpu/pull/486) | 0.10.3: one wrapper per runtime; re-unboxing no longer multiplies memory pressure. |
| [webgpu#455](https://github.com/wcandillon/react-native-webgpu/issues/455) | Open: a device shared between JS runtimes crashed within seconds (before implicit sync became default). |
| [webgpu#444](https://github.com/wcandillon/react-native-webgpu/issues/444), [#453](https://github.com/wcandillon/react-native-webgpu/pull/453) | Fifo only; missing a vsync quantizes the frame rate; iOS mailbox/immediate are no-ops. |
| [webgpu#458](https://github.com/wcandillon/react-native-webgpu/issues/458) | iOS layer configured off the main thread. |
| [webgpu#333](https://github.com/wcandillon/react-native-webgpu/issues/333) | Directional-shadow crash at `present()` on iPhone (0.5.8). |
| [webgpu#350](https://github.com/wcandillon/react-native-webgpu/issues/350) | No official tab-switching pattern. |
| [skia#3999](https://github.com/wcandillon/react-native-skia/issues/3999), [#4079](https://github.com/wcandillon/react-native-skia/issues/4079), [#4090](https://github.com/wcandillon/react-native-skia/pull/4090) | Cross-runtime wrappers each charge full memory; UI-runtime OOM. |
| [skia#3696](https://github.com/wcandillon/react-native-skia/issues/3696) | Per-frame SkImages crossing threads crashed when `dispose()` was a no-op. |
| [skia#3604](https://github.com/wcandillon/react-native-skia/issues/3604) | 60 Hz cap without `CADisableMinimumFrameDurationOnPhone`. |
| [skia#3968](https://github.com/wcandillon/react-native-skia/issues/3968) | Shader compilation hitches on first appearance; warm up offscreen. |
| [skia#4097](https://github.com/wcandillon/react-native-skia/issues/4097) | Torn frame when a React commit and shared-value writes land in one JS task. |
| [skia#4039](https://github.com/wcandillon/react-native-skia/issues/4039) | Canvas stops presenting with animated ancestors + layout animations + gestures. |
| [skia#4067](https://github.com/wcandillon/react-native-skia/pull/4067) | Dawn executes command buffers in submission order; `MakeNativeTextureFromImage` stalls a full GPU round trip. |
| [three#30560](https://github.com/mrdoob/three.js/issues/30560), [#32916](https://github.com/mrdoob/three.js/issues/32916), [forum 91904](https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904) | WebGPURenderer per-object CPU cost is higher than WebGL's; cold first frame slower. |

## Example apps

- [Skia example — WebGPU](https://github.com/wcandillon/react-native-skia/tree/main/apps/example/src/Examples/WebGPU): `useThreeScene.ts` (JS thread, new SkImage per frame), `makeSkiaTexture.ts`, `Cloth.tsx` (Skia texture redrawn per frame, fixed-step simulation clamped to 1/60 s), `Helmet.tsx`.
- [RN WebGPU example — ThreeJS](https://github.com/wcandillon/react-native-webgpu/tree/main/apps/example/src/ThreeJS): `makeWebGPURenderer.ts`/`disposeWebGPURenderer` (QuadMesh listener workaround), `Backdrop.tsx` (TSL `backdropNode`, needs `antialias: false`), `PostProcessing.tsx`, `Memory.tsx` (the #445 harness), `Retargeting.tsx` (split `.gltf`: RN's GLTFLoader cannot `new Blob([ArrayBuffer])`).
- [RN WebGPU example — Reanimated](https://github.com/wcandillon/react-native-webgpu/tree/main/apps/example/src/Reanimated): UI-runtime and dedicated-runtime raw WebGPU loops.
- [Software Mansion Bundle Mode showcase](https://github.com/software-mansion-labs/Bundle-Mode-showcase-app): three r186 on a dedicated runtime; patches `GPURenderBundleEncoder`; sets `self`; parses glTF on JS and ships typed arrays; dedicated thread "stays smooth even when the JS thread is busy".

## Community guides

- [Utsubo — 100 three.js tips (2026)](https://www.utsubo.com/blog/threejs-best-practices-100-tips): ~100 draw calls on mobile, instancing/BatchedMesh, `compileAsync`, KTX2, cap pixel ratio at 2, shadow `autoUpdate=false`, `RenderPipeline`. Opinion and practice, not specification.
- [Codrops — efficient three.js scenes](https://tympanus.net/codrops/2025/02/11/building-efficient-three-js-scenes-optimize-performance-while-maintaining-quality/).
- [pmndrs/native](https://github.com/pmndrs/native): R3F on React Native is moving to WebGPU; "pre alpha".

## Measurements made in this repository

See `performance.md` → "Measured on device".
