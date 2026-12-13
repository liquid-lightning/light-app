# Symptoms, causes, fixes

Every row was hit in this repository or is documented upstream (source in
brackets). Search this table by symptom first.

| Symptom | Cause | Fix |
|---|---|---|
| App killed after 15–90 s; crash report `HadesGC::OldGen::allocSlow → oom` under `SerializableObject::toJSValue` | A new `SkImage` per frame published through a shared value; each wrapper on the UI runtime charges the full texture size to its GC [repo; skia#3999, #4079] | Wrap the texture once; draw in a `SkiaGraphiteView` (mode B host) |
| Screen freezes when a tab or screen reappears, then the OS kills the app (`cpu_resource`) | A hidden `SkiaGraphiteView` kept receiving recordings; they never drop and all replay on the main thread [repo; Skia Graphite docs] | Gate on `useRenderVisibility()`; the hooks do it |
| `ReferenceError: GPURenderBundleEncoder doesn't exist`, SIGABRT on the runtime's queue thread | three tests `instanceof GPURenderBundleEncoder`; interface objects exist only on the main runtime [repo; SWM showcase patch] | `installThreeEnvironment()` (runtime initializer) |
| three's loop never runs / `self is not defined` on a worklet runtime | `Animation` reads `self.requestAnimationFrame`; React Native defines `self` on the main runtime only | `installThreeEnvironment()` |
| `[Worklets] Cannot copy value of type LoadingManager` | `import * as THREE` is not import-forwarded; the namespace is copied by value [repo] | Named imports from `three/webgpu` / `three/tsl` |
| Render error `[Worklets] Cannot copy value of type DecoratedImpl` at a `scheduleOnRuntime` call | A worklet used `d.vec2f(…)` from `import * as d from 'typegpu/data'`; the namespace is copied by value [repo] | Named import (`import { vec2f } from 'typegpu/data'`) for anything used inside a worklet |
| SIGABRT on a worker runtime's queue at startup or first call; stderr `Tried to synchronously call a Remote Function` | worklets ≥ 0.14 forwards only exact module specifiers; a worklet imported from a subpath or package not listed, so its binding was captured as a JS-thread function [repo; worklets#11402] | List every specifier a worklet imports from in `importForwarding.moduleNames`; name each TypeGPU wrapper exactly `scene.worklet.ts` (matched by `relativePaths`); restart Metro with `--clear` |
| Two TypeGPU effects show the same scene | Their `scene.worklet.ts` wrappers have identical code; Bundle Mode names a worklet's file after a hash of its code, so they share one file holding the last scene written [repo] | Rename the `createScene` import in each wrapper (`createScene as createFlowFieldScene`) |
| `TypeError: undefined is not a function` inside a worklet; dev stack points at the `scheduleOnRuntime` line | A worklet calls another worklet declared **later** in the file; the plugin's bindings are not hoisted [repo, twice] | Declare callees above callers |
| Scene renders (frames counted) but the view stays black on Skia's device | `renderer.compileAsync()` before the first frame [repo: modes B and C] | `precompile: false` (default); only enable on a dedicated device after verifying |
| Uncaught error in a worker runtime aborts the whole app | Exceptions escaping a worker event loop are fatal [repo] | Catch in every task, promise chain, frame callback; stop the scene instead |
| Effects keep costing CPU on another tab / under a pushed screen | Nothing pauses on its own: tabs and stacks keep screens mounted [repo] | `useRenderVisibility`; `useRenderClock` for Skia |
| UI thread at 14–55 fps while effects run | GPU frame loops on the UI runtime (formerly `@typegpu/react`'s `useFrame`) block the main thread in `getCurrentTexture`/`present` [repo, measured] | Render off the UI runtime (`useGpuScene`) |
| GPU-bound full-screen effect at ~20 fps even off the main thread | Drawing buffer at 3× | `pixelRatio` 1–2 [repo, measured] |
| A Skia object arrives in a worklet without its methods | react-native-webgpu's structural serializer claimed it because it registered first [repo] | Import `react-native-skia` before `react-native-webgpu` (`src/core/gpu/install.ts`) |
| `render()` throws "called before the backend is initialized" | r186 throws instead of warning [three source] | `await renderer.init()` first (host does) |
| Memory grows across opening/closing 3D screens | Renderer not disposed, or r184–r186 listener leak [webgpu#445] | `setAnimationLoop(null)` + `renderer.dispose()`; watch `js_externalBytes`; clear `QuadMesh` listeners if it persists |
| (Resolved) three r187 needs `FinalizationRegistry` | three #34368 uses it; older Hermes lacked it [webgpu#445] | Hermes V1 (RN 0.88) ships it; no polyfill |
| Blank WebGPU canvas | Missing `present()`, zero layout size at `getContext`, or buffer size 0 [RN WebGPU docs] | Host presents; get the context after layout |
| Blurry 3D | Buffer not scaled to the pixel ratio [RN WebGPU docs] | `pixelRatio` option (host sets buffer size) |
| Skia-drawn texture looks washed out / too dark in three | sRGB pixels in a non-sRGB format; three does not decode them [Skia docs] | Use `colorNode` from `createSkiaTexture`, not `material.map` |
| Skia-drawn texture shows upside down on a three mesh (watch hands at the wrong time) | three flips images on upload; a texture it never uploaded is not flipped, so v = 1 samples Skia's bottom row [repo, device] | `colorNode` from `createSkiaTexture` samples with v flipped; custom nodes must flip v too |
| Skia texture shows last frame's content in three | Missing `surface.flush()` before the render [Skia docs] | `SkiaTexture.draw()` flushes |
| Canvas size stays 0×0 | `useCanvasSize()`'s `onLayout` not passed to the `<Canvas>` [Skia 3.4+ types] | `const { size, onLayout } = useCanvasSize()` → `<Canvas onLayout={onLayout}>` |
| `useIsFocused`/navigation hook throws or reads nothing inside a Skia `<Canvas>` | Skia renders children with its own reconciler; React context does not reach them [Skia docs] | Call `useRenderVisibility`/`useRenderClock` in the component that renders the canvas; pass the clock down |
| Every TypeGPU effect stops at once; log `[gpu] Scene stopped` | An uncaptured WebGPU error (e.g. an invalid pipeline) on the shared device: kit stops every scene on that device [kit] | Fix the shader (bisect it); see `typegpu.md` Shader rules |
| TypeGPU shader fails to compile with a struct field named `from` (or another WGSL keyword) | Struct keys become WGSL identifiers [repo] | Rename the field (`startColor`, not `from`) |
| Effect renders wrong colors or fails validation on Android | Pipeline targets hard-coded `bgra8unorm`; Android prefers `rgba8unorm` [RN WebGPU docs; not device-tested] | `targets: { format: surface.format }` |
| Surfaces in a scroll view render while scrolled away | A `ScrollView` keeps all children mounted [repo] | Pass each surface's `active` from the viewport (`performance.md`) |
| 3D frame rate quantized to 60/40/30 | Fifo present; a missed vsync waits a whole interval [webgpu#444] | Keep frame time under 8.3 ms; lower resolution |
| Worker-runtime animation stutters or caps below 60 | Worklets' `requestAnimationFrame` polyfill is a 16 ms timer [worklets source] | `installVsyncAnimationFrame` + `useVsyncAnimationFrames` (the hooks) |
| three on the runtime follows the UI thread's frame rate | The frame driver ticks from the UI thread's display link [repo, measured] | Fix whatever blocks the UI thread |
| GLTF/texture loading fails on the three runtime | No `fetch`, `XMLHttpRequest`, `createImageBitmap`, `TextDecoder` there [repo probe] | Load bytes on JS; see `assets.md` |
| `.gltf` loads in dev, fails in release | Release flattens asset names; relative `.bin`/image URIs break [RN WebGPU docs] | Ship `.glb` (mind embedded-image decode limits) |
| Dev client: "Could not reach http://…:8081 … local network address" | Fingerprint hashing of prebuilt GPU binaries took ~12 s > dev-launcher's 10 s timeout [repo] | `.fingerprintignore` excludes `node_modules/*/libs` binaries |
| Native build fails: "Dawn version mismatch" | Skia and WebGPU link different Dawn tags [both docs] | Upgrade `react-native-skia` and `react-native-webgpu` together; both pinned |
| Torn Skia frame once | React commit + shared-value writes in one JS task [skia#4097] | Separate the writes, or accept until fixed upstream |
| Hitch the first time an effect appears | Shader compilation [skia#3968; three] | Warm up offscreen / `compileAsync` on a dedicated device |
| Errors in a worker runtime only show the scheduling line | Dev builds attach the schedule-site stack [worklets] | Catch in the worklet, send `String(error) + stack` back with `scheduleOnRN` |
