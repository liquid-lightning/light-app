---
name: gpu-rendering
description: How to render with React Native Skia (v3, Graphite), three.js (WebGPURenderer) and TypeGPU / raw WebGPU — alone or combined — at 120 fps without freezing, leaking, or crashing. Use whenever work adds, changes, debugs, reviews, or profiles anything drawn on the GPU — Skia canvases, drawings, animations or SkiaGraphiteView; three.js, TSL, 3D scenes or models; TypeGPU pipelines, shaders ('use gpu'), uniforms or @typegpu/* packages; react-native-webgpu canvases, GPU devices, textures shared between libraries, or worklet runtimes running GPU code — such as animated backgrounds, shader effects, model viewers, charts on 3D surfaces, or glass/blur over 3D. Also use when a screen with Skia, 3D or shaders is janky, drops frames, freezes on return, grows memory, renders black or upside down, or when choosing which library should draw something — even if the request only says "add a shader", "add a 3D thing", "animate this", or "make it smooth".
---

# GPU rendering: Skia + three.js + TypeGPU

Three renderers share one copy of Dawn (Google's WebGPU) in this app:

| Renderer | Draws | Package |
|---|---|---|
| **Skia v3** (Graphite) | 2D: UI, vector, text, images, SkSL shaders, filters | `react-native-skia` |
| **three.js** `WebGPURenderer` | 3D scenes: meshes, lights, materials, TSL | `three` on `react-native-webgpu` |
| **TypeGPU** | Your own shaders and compute, written in TypeScript (`'use gpu'`) | `typegpu`, `@typegpu/*` on `react-native-webgpu` |

They are independent until one must read pixels another drew. Every
performance problem measured here came from one of three mistakes: running
GPU frame loops on the wrong thread, rendering at a resolution nobody needs,
or rendering things nobody can see. This file is the map; `references/` holds
the depth. Verified on react-native-skia 3.0.3, react-native-webgpu 0.10.5
(both pinned, Dawn `chrome-m154`), three 0.186.1, typegpu 0.12, worklets
0.10.1 (Bundle Mode), Reanimated 4.5.1, Expo 57 / RN 0.86, iPhone 16 Pro
(120 Hz). Typechecked against react-native-skia 3.14.0 and
react-native-webgpu 0.28.0 (both on Dawn binaries release 158.1.0), typegpu
0.12.12, worklets 0.14 / Reanimated 4.8, three 0.187, Expo 58 / RN 0.88; not
yet re-measured on a device.

## Choose what draws it

1. **2D** (UI, charts, paths, text, image effects) → Skia `<Canvas>`.
2. **A 3D scene** → three.js on its own WebGPU canvas (mode A).
3. **A full-screen or per-pixel effect you write yourself** (gradients,
   noise, SDFs, simulations, compute) → TypeGPU on its own WebGPU canvas.
4. Then ask: **does one library need to read pixels another drew?** Putting
   UI *over* 3D or an effect is not reading pixels — the OS composites
   separate layers for free.

| Mode | What | Use when | Cost | Device | API |
|---|---|---|---|---|---|
| **A** | three.js on its own WebGPU `<Canvas>` | **Default for any 3D**; UI layered with views or Skia canvases | Lowest | Dedicated (isolated) | `useThreeCanvas` |
| **B** | three.js rendered offscreen, drawn by Skia in a `SkiaGraphiteView` | Skia must process the 3D image: backdrop blur, masks, clip paths, SkSL over it, 3D inside a Skia scene | Highest: extra passes, Skia's lock | Skia's (required) | `useThreeSkiaView` |
| **C** | Skia draws into a texture three.js samples | Text, gauges, charts, UI on 3D surfaces | Low if redrawn only on change | Skia's (required) | `createSkiaTexture` + a hook on Skia's device |
| **D** | Skia alone | All 2D | Per frame: shared-value writes only | Skia's | `<Canvas>` + `useRenderClock` |
| **E** | TypeGPU / raw WebGPU on its own `<Canvas>` | Custom shaders, effects, backgrounds, compute | One fullscreen pass per drawn frame | Skia's (today) | `useGpuScene` + `scene.ts` / `scene.worklet.ts` |

Combinations work: A + overlays (usual), B + C, A + E side by side. Before B,
check whether three can do it alone (TSL `backdropNode`, `RenderPipeline`
post-processing) — then it is A. Recipes: `references/modes.md` (A–D) and
`references/typegpu.md` (E). TypeGPU / TypeGPU Kit API itself: the official
skills `.agents/skills/typegpu` and `.agents/skills/typegpu-kit`.

## The foundation in `src/core`

Use these; do not hand-roll renderers, loops, devices, or visibility logic.

**`src/core/gpu/`** — device level, shared by every GPU surface
- `getGpuDevice()` — Skia's device as a `GPUDevice`. Required for textures
  shared with Skia (B, C). Never destroyed; when Skia replaces a lost device
  (Skia 3.13 does), the next call imports the new one.
- `useGpuDevice()` — the same as React state, so hosts restart on a replaced
  device.
- `getGpuRoot()` — a JS-thread TypeGPU root on that device (replaced with
  it), for JS-thread GPU work such as textures handed to a scene.
- `requestDedicatedGpuDevice()` — one isolated device (own queue and lock),
  requested on the JS runtime so `device.lost` works; re-requested after loss.
- `useGpuScene(createScene, options, { maxPixelRatio?, alphaMode?, active? })`
  → kit's `{ canvas, scene, error }` — hosts a TypeGPU Kit scene on the
  shared `gpu-scenes` worker, on Skia's device, paused when hidden. Spread
  `canvas` on `<Canvas>`; `scene.send(worklet, ...args)` calls into it.
  `maxPixelRatio` default 2 (never above the screen).
- `useRenderVisibility(active?)` — screen focused ∧ app in foreground ∧
  `active`. Call outside a Skia `<Canvas>` (its reconciler has no navigation
  context).
- `useRenderClock(running)` — pausable replacement for Skia's `useClock` (ms).
- `frame-driver.ts` — display-driven `requestAnimationFrame` for the `three`
  runtime (kit relays vsync to its own worker).
- `install.ts` — first import of `index.ts`: TextDecoder polyfill, Skia before
  WebGPU (serializer order, a safeguard since webgpu 0.14), `installWebGPU()`
  on the UI runtime.

**`src/core/three/`** — public surface is `index.ts`
- `useThreeCanvas(factory, options)` → `{ ref, onLayout, invalidate }` for a
  react-native-webgpu `<Canvas>` (mode A; `device: 'skia'` for C).
- `useThreeSkiaView(factory, options)` → same, for a `<SkiaGraphiteView
  android={{ opaque: true }}>` (mode B; the scene may add `draw`).
- `createSkiaTexture(device, size)` → `{ map, colorNode, draw, dispose }`
  (mode C; call inside a factory).
- `fitDistance(camera, radius)` — camera distance that fits a bounding sphere
  on both axes; `fov` is vertical, so a fixed distance crops the sides when
  the view is narrower than the one it was tuned on.
- Types: `ThreeSceneFactory`, `ThreeScene`, `ThreeSkiaScene`,
  `ThreeSceneContext` (`renderer`, `device`, `size` px, `pixelRatio`).
  A `ThreeScene` may return `render()` to draw the frame itself instead of
  `renderer.render(scene, camera)` — post-processing through a
  `RenderPipeline`.
- Options: `pixelRatio` (default `min(screen, 2)`), `renderer` (`antialias`
  default true, `alpha`, `samples`, `outputBufferType`, …), `frameloop`,
  `active`, `precompile` (default false — black output on Skia's device).

Both hosts (three hooks, `useGpuScene`) guarantee: rendering on a dedicated
worklet runtime (off JS and off the main thread), at most one frame per
display frame, zero CPU while paused, correct init and teardown order, errors
contained instead of aborting the app. The three hooks also keep one
`SkImage` per mode B scene instead of one per frame.

## Writing a surface

1. Choose what draws it (above).
2. Write the per-frame code beside the component: for three.js a
   **module-level `'worklet'`** factory in `scene.ts`; for TypeGPU a plain
   `scene.ts` (`createScene`) plus a one-line `'worklet'` wrapper in
   `scene.worklet.ts` (exact name — Babel forwards it by file name), with
   the import renamed per scene: identical wrapper code shares one Bundle
   Mode file, so every such scene would run the same one.
   ```ts
   // three.js
   export const makeScene: ThreeSceneFactory = ({ size, device }) => {
     'worklet'
     const camera = new PerspectiveCamera(40, size.width / size.height, 0.1, 50)
     camera.position.set(0, 0, fitDistance(camera, 2))
     return { scene, camera, update: (seconds, delta) => {}, dispose: () => {} }
   }
   ```
   ```ts
   // TypeGPU: scene.ts
   export function createScene(root: TgpuRoot, surface: Surface, options: Options) {
     const params = root.createUniform(Params)
     const pipeline = root.createRenderPipeline({ /* … */ targets: { format: surface.format } })
     return {
       frame(frame: Frame) {
         params.write({ time: frame.time })
         pipeline.with(frame.encoder).withColorAttachment({ view: surface.view(frame) }).draw(3)
       },
     }
   }
   // scene.worklet.ts
   import { createScene as createMyScene } from './scene'
   export const myScene: typeof createMyScene = (root, surface, options) => {
     'worklet'
     return createMyScene(root, surface, options)
   }
   ```
3. Render it: `const { ref, onLayout } = useThreeCanvas(makeScene)` →
   `<Canvas ref={ref} onLayout={onLayout} style={style} />`, or
   `const { canvas } = useGpuScene(myScene, options, { maxPixelRatio })` →
   `<Canvas {...canvas} style={style} />`.
4. Choose `pixelRatio` / `maxPixelRatio` from the content (table below), and
   say why in a comment at the call.
5. Give the component an `active?: boolean` prop and pass it to the hook, so
   whoever places it can pause it when it is not visible (scrolled off,
   covered, collapsed).
6. Live app data reaches a running scene through a `Synchronizable` created
   in the component (three: factory built once with `useState`; TypeGPU: in
   `options`), or for TypeGPU through `scene.send` — never by restarting the
   scene (`references/modes.md`, `references/typegpu.md`).
7. Free what you create in `dispose` / `destroy`; the hosts dispose the
   renderer and canvas.
8. Verify on a device (below).

### Resolution by content

| Content | `pixelRatio` / `maxPixelRatio` | Why (measured where noted) |
|---|---|---|
| Soft, blurry, gradient, noise-flow shaders | 1 | Full-screen noise-flow shader: GPU-saturated at 3× (UI 22 fps); at 1× UI 120, no visible difference |
| Shaders with sharp SDF edges or thin lines | 1.5 | Keeps edges crisp at a quarter of the 3× pixel count |
| 3D scenes | 2 (hook default) | A 3× buffer is 2.25× the pixels for little visible gain |
| Still effects (draw only on change), per-pixel grain | Full screen ratio | Drawn on change only, so the cost is one frame |
| Many small surfaces visible at once | 1–1.5 | Their costs add up; small surfaces hide resolution |
| Skia `<Canvas>` | (no prop) | Fixed at the screen scale; draw expensive content into a smaller offscreen surface if needed |

## Non-negotiables

Each of these broke something here or is a documented hard requirement.

**Worklet code (three.js scenes, TypeGPU `scene.worklet.ts` / `send` worklets — anything on a worker runtime)**
- Inside a worklet, use only **named** imports of forwarded modules: never
  `import * as THREE`, and never `d.vec2f(…)` from `import * as d from
  'typegpu/data'` — namespaces are not forwarded and get copied by value
  ("Cannot copy value of type `LoadingManager`" / "`DecoratedImpl`").
  Namespaces are fine in `'use gpu'` shader code, in TypeGPU `scene.ts`
  (loaded whole, not a worklet), and on the JS thread.
- Mark every runtime-side function `'worklet'`, and **declare a worklet above
  any worklet that calls it** — later declarations are captured as
  `undefined` ("undefined is not a function").
- Build three.js objects on the runtime; never pass them across. Pass plain
  data, typed arrays, devices, contexts, Skia objects, TypeGPU resources.
- Keep runtime-side state on the runtime's `globalThis`, not module scope
  (TypeGPU scenes keep it in the `createScene` closure).
- Never let an exception escape a worker task, promise, or frame callback:
  it aborts the app.

**Rendering**
- Never draw + present GPU frames from the Reanimated UI runtime (on iOS it is
  the main thread). Use the hosts (`useThreeCanvas`, `useGpuScene`).
- Never render what cannot be seen — and for `SkiaGraphiteView`, never record
  while hidden (backlog replay freezes the app).
- Never publish a new `SkImage` per frame through a shared value to another
  runtime (UI-runtime OOM). Wrap a texture once.
- Textures shared with Skia live on `getGpuDevice()`. Dispose Skia
  images/surfaces before `texture.destroy()`. `flush()` before sampling. Skia
  textures sampled by three must flip v (`createSkiaTexture` does).
- Pipelines target the context's format (`surface.format` in kit scenes,
  `navigator.gpu.getPreferredCanvasFormat()` otherwise), never a hard-coded
  `bgra8unorm` (Android prefers `rgba8unorm`).
- three.js: pass `device`; never `context.configure()` yourself; `await
  renderer.init()` before `render()`; `present()` after every render on a
  WebGPU canvas; teardown = `setAnimationLoop(null)` + `renderer.dispose()`,
  then release the output (`context.unconfigure()` / `graphite.dispose()`).
- Mode B: `dispose()` each `GraphiteRecording` after `submit()`, and skip a
  frame while `pendingFrames >= 2`.
- Keep `src/core/gpu/install.ts` the first import of `index.ts`
  (`react-native-skia` before `react-native-webgpu`).
- Upgrade `react-native-skia` and `react-native-webgpu` together (same Dawn
  tag, both pinned).

## Good practice every time

- One draw call for many objects (instancing, batching); animate per-instance
  data on the GPU from one uniform (TSL or TypeGPU); budget ~100 draw calls.
- Content that changes on input, not over time: three `frameloop: 'demand'`
  with `invalidate()`; a TypeGPU scene's `frame` returns without calling
  `surface.view(frame)` when nothing changed.
- Redraw Skia textures only when content changes.
- Per frame, only encode: create pipelines, paints, materials, vectors once;
  write size-dependent uniforms only when the size changed.
- Skia: shared values as props (no React state per frame), `useCanvasSize()`
  (its `onLayout` on the canvas, not `onSize`), `useRenderClock` (not
  `useClock`), fewer larger canvases.
- Assets: load bytes on the JS thread; the worker runtimes have no `fetch`,
  `TextDecoder`, or `createImageBitmap` (`references/assets.md`).

## Verify on a device

Simulator and typecheck prove little here. On a phone (dev client, Metro on a
free port):
1. Open the screen; confirm it renders (not black, not upside down) —
   `xcrun devicectl device capture screenshot` works without touching the phone.
2. Measure UI fps and worst frame, and frames drawn per surface, with a
   temporary probe posting to a LAN sink (`references/performance.md`).
   Expect UI 120 / ≤ 17 ms and one draw per display frame per visible surface.
3. Make it invisible — another tab, a pushed screen, the background, off
   screen via `active`; confirm drawn frames drop to 0.
4. Open and close it repeatedly; watch `js_externalBytes` on each runtime.
5. Measure after a **full reload** — Fast Refresh can leave stale worklets and
   restarted scenes behind.
6. Remove the probe.

## Known open issues

- Opening a screen that mounts a full-screen GPU surface stalls the main
  thread once for 60–260 ms (worst with three.js, ~250 ms). Not isolated:
  surface creation, pipeline compilation, the navigation transition, or
  device-lock contention are the suspects.
- TypeGPU scenes share Skia's device (lock and error watch: one uncaptured
  error stops every kit scene); a dedicated device would isolate them.
- The kit host (`useGpuScene`) is not yet measured on a device; the numbers
  here come from the previous host.
- A full-screen shader doing 12 noise samples per pixel is GPU-bound at ~96
  fps at 1×; drop below 1× if it must hit 120.
- `precompile` (`compileAsync`) renders black on Skia's device.
- The three.js frame driver follows the UI thread's display ticks: a blocked
  UI thread slows its pacing (not GPU work).
- Model loading on worker runtimes is unimplemented; `TextDecoder` is missing
  there.

## References

Read the one that matches the task:
- `references/modes.md` — modes A–D in depth: when, cost, recipe, traps,
  combinations, live data, R3F notes.
- `references/typegpu.md` — mode E: the kit host (`useGpuScene`), scene file
  convention, Babel setup, shader rules, measured costs.
- `references/threading-and-worklets.md` — threads and their costs, the worker
  runtimes, the frame driver, Bundle Mode rules, what exists on a runtime,
  crossing runtimes, locks, worker-runtime errors.
- `references/lifecycle-and-memory.md` — init/teardown order, visibility,
  pause vs dispose, texture/image lifetimes, Hermes external memory, leaks,
  device loss.
- `references/performance.md` — measurement method, measured numbers, the
  checklist by impact, three.js and Skia specifics, many surfaces at once.
- `references/skia-v3.md` — how Skia v3 makes frames, threads and locks,
  animation, pausing, resolution, known issues.
- `references/assets.md` — models, textures, HDRs on this stack.
- `references/gotchas.md` — symptom → cause → fix table.
- `references/sources.md` — every doc, source file, issue, and example behind
  these claims.
