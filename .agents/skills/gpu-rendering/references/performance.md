# Performance

Read this when a GPU surface drops frames, when choosing quality settings for
a new scene, or before claiming something "runs at 120".

## Contents
- Targets and how to measure
- Measured on device (this repo)
- The checklist, in order of impact
- three.js specifics
- Skia specifics
- Many live surfaces at once
- What not to do

## Targets and how to measure

Target: iPhone 16 Pro, 120 Hz. UI thread at 120 fps with worst frame ≤ 17 ms
on every screen, during scrolling and transitions; each visible scene renders
once per display frame. Measure in a dev build for regressions and in a
release build before quoting numbers.

A probe that has worked here (remove it afterwards):
- UI-thread fps and worst gap: `scheduleOnUI` a `requestAnimationFrame` loop
  that counts frames and posts once a second via `scheduleOnRN`.
- JS fps: the same with the JS `requestAnimationFrame`.
- Rendered three.js frames: increment a counter on the three runtime's
  `globalThis` per rendered frame; read and reset it each second with
  `scheduleOnRuntime(getThreeRuntime(), …)`.
- Ship lines to the laptop: `fetch(POST)` to a small Node HTTP sink on the
  LAN (`0.0.0.0:8099`); React Native DevTools sees only the JS runtime.
- Navigate without touching the phone: `xcrun devicectl device process launch
  --device <UDID> --payload-url "<scheme>://<route>" <bundle-id>`, and capture
  with `xcrun devicectl device capture screenshot --device <UDID> --destination x.png`.
- Memory: `HermesInternal.getInstrumentedStats()` (`js_externalBytes`) per
  runtime; three's `renderer.info.memory`.
- GPU/CPU attribution: Instruments (Time Profiler, Metal System Trace).

## Measured on device

iPhone 16 Pro, dev build. Workloads:
- **Noise flow**: full-screen TypeGPU fragment shader, 12 noise samples per
  pixel.
- **Gradient**: full-screen TypeGPU fragment shader, a few ALU ops per pixel.
- **Small surfaces**: two or three live surfaces about a third of the screen
  tall, visible together in a scroll view.
- **Hidden**: three animated TypeGPU effects mounted on a tab the user is not
  looking at.

TypeGPU through `@typegpu/react`'s `useFrame` (frame loops on the UI runtime,
canvases at 3×; that package is no longer a dependency):

| Run | Nothing visible, hidden effects | Small surfaces | Scrolling them | Noise flow |
|---|---|---|---|---|
| `useFrame` on the UI runtime | UI 118 | ~58 | ~50 | **14** |
| Loops on JS thread | 120 | 100–120 | 87–111 | 22 (GPU saturated) |
| + canvases at 1× | 120 | 104–120 | 107–120 | **114–120** |

With noise flow on screen, `draw` held the main thread ~830 ms of every
second, worst frame 82 ms. The hidden effects cost ~690 ms/s.

three.js on the `src/core/three` hooks (TypeGPU switched off to isolate it):

| Workload | UI fps / worst | three.js frames rendered per second |
|---|---|---|
| Scenes mounted on a hidden screen | 120 / 8 ms | 0 |
| Three small scenes visible together | 120 / 8 ms | 360 (3 × 120) |
| Mode A: 2,304 instanced boxes, full screen, 2× | 120 / 8 ms | 120 |
| Mode B: torus knot + Skia backdrop blur, full screen | 120 / 8 ms | 120 |
| Mode C: cube with a Skia-drawn texture, full screen | 120 / 8 ms | 120 |

With TypeGPU `useFrame` loops still running on the UI runtime, the same mode A
scene ran UI 55 fps and three at 54 — the frame driver follows the UI thread's
display ticks (see `threading-and-worklets.md`).

TypeGPU on the previous app host (a dedicated effects worklet runtime, one
draw per display frame, 1–1.5×, paused when not visible), everything on. The
current kit host (`useGpuScene`) uses the same model and is **not yet
measured on a device**:

| Workload | UI fps / worst | Effect frames drawn per second | CPU per drawn frame |
|---|---|---|---|
| Hidden | 120 / 8 ms | 0 | — |
| Small surfaces (2 animated) | 120 / 8 ms | 240 | ~2 ms encode + ~0.3 ms present |
| Noise flow, 1× | 120 / 8 ms | ~96 (GPU-bound) | ~4.3 ms, mostly waiting for a drawable |
| Gradient, 1× | 120 / 8 ms | 120 | ~1 ms |

Unresolved: opening a screen that mounts a full-screen GPU surface stalls the
main thread once for 60–260 ms (largest with three.js); not yet isolated.

## The checklist, in order of impact

1. **Keep frame loops off the UI runtime.** On iOS it is the main thread.
   Render on the three runtime (the hooks do), or the JS thread for simple
   cases. Never `useFrame`/`useFrameCallback` a GPU draw + present.
2. **Pause what is not visible.** Focus, app state, and anything only the
   caller knows (scrolled off, covered). The hooks do the first two; pass
   `active` for the rest.
3. **Choose the resolution.** Drawing buffers default to the screen's ratio
   capped at 2 in the hooks (`pixelRatio` option). A 3× buffer is 2.25× the
   pixels of 2× and 9× the pixels of 1×. Use 1–1.5 for soft, blurred, or
   decorative content; measured: a full-screen noise-flow shader went from 22
   to 114–120 fps just by rendering at 1×.
4. **Choose the device.** A dedicated device for anything that does not share
   textures with Skia (mode A default) — no contention with Skia's lock.
5. **One draw call per many objects.** Instancing (`InstancedMesh`),
   `BatchedMesh`, shared materials, merged static geometry. Budget about 100
   draw calls on mobile (`renderer.info.render.drawCalls`). WebGPURenderer's
   per-object CPU cost is currently higher than WebGL's (three#30560, #32916).
6. **Animate on the GPU.** Drive per-instance motion in TSL from a single
   uniform (one float per frame for 2,304 boxes) instead of
   `setMatrixAt` per instance per frame.
7. **Render on demand** for scenes that change on interaction, not over time:
   three `frameloop: 'demand'` + `invalidate()`; a TypeGPU scene skips
   `surface.view(frame)` when nothing changed (nothing is presented).
8. **Redraw Skia textures only when their content changes** (a clock face
   redraws once a second, not 120 times).

## three.js specifics

- **Output pass.** When `outputColorSpace` (sRGB by default) or tone mapping
  differ from the working space, three renders into an internal render target
  of `outputBufferType` (HalfFloat by default) and converts in a separate
  full-screen pass (`Renderer.js`). That is on by default, including the
  offscreen mode B target. To trim: `outputBufferType: UnsignedByteType`
  (quality cost), or do tone mapping/color conversion inside a `RenderPipeline`
  (post-processing), which folds it into its final quad.
- **Antialiasing.** `antialias: true` = 4× MSAA on that internal target. The
  hooks default to it. With post-processing, prefer `antialias: false` plus
  FXAA/SMAA. TSL `backdropNode`/`viewportSharedTexture` need `antialias: false`.
- **Shader warm-up.** `renderer.compileAsync(scene, camera)` avoids
  compile stutter. **Measured: on Skia's device it left the output black (both
  mode B and C) while frames kept rendering; on a dedicated device it worked.**
  The hooks default `precompile: false`; enable it only on a dedicated device,
  and verify on device.
- **Shadows.** Few casters, tight frusta, `light.shadow.autoUpdate = false` for
  static lights. `PCFSoftShadowMap` is gone in r186. Directional-shadow
  receivers crashed at `present()` on an iPhone in webgpu#333 (old version) —
  verify before shipping shadows.
- **Per-frame allocations.** None in `update`: reuse vectors, colors, paints.
- **Instance culling.** When a vertex shader moves instances, set
  `frustumCulled = false` (identity bounds would cull them wrongly).
- **`renderAsync()` is deprecated** (r181); use `render()` after `init()`.
- **WebGL vs WebGPU**: three's maintainers still call WebGPURenderer
  experimental; React Native has no WebGL path through react-native-webgpu, so
  this is the renderer — keep scenes lean.

## Skia specifics

- Retained mode: animate with shared values as props; a React re-render
  re-records the whole canvas on the JS thread.
- `useClock` cannot pause; use `useRenderClock(visible)`.
- A canvas with no animated values costs nothing after its first frame — use
  static Skia overlays (vignettes, frames, labels) over 3D freely.
- No resolution prop: to render a Skia effect cheaper, draw it into a smaller
  offscreen surface and draw that scaled.
- Canvas size: `useCanvasSize()` gives `{ size, onLayout }`; pass `onLayout`
  to the `<Canvas>`. `onSize` is deprecated since Skia 3.5.
- First-use shader compilation stalls (skia#3968): warm up offscreen.
- Every Skia view presents on the main thread and takes Skia's global lock:
  fewer, larger canvases scale better than many small ones.

## Many live surfaces at once

- Every mounted surface is a live renderer, and a `ScrollView` keeps all its
  children mounted. Pause the ones off screen through `active`, from
  `FlatList`/`FlashList` `onViewableItemsChanged` or from the scroll offset
  against each item's layout. Start them a little before they scroll in.
- Their costs add up: use a low `pixelRatio` (1–1.5) for small surfaces, or
  show a static image and render live only where the user focuses.
- During a transition between screens both are mounted; the hooks pause the
  one that loses focus.

## What not to do

- A new `SkImage` per frame through a shared value (UI-runtime OOM).
- A `SkiaGraphiteView` recording while hidden (backlog replay freeze).
- GPU draw + present inside a Reanimated frame callback on the UI runtime.
- Re-creating pipelines, materials, or paints per frame (create them once in
  `createScene` / the factory).
- `Skia.Image.MakeNativeTextureFromImage` per frame (synchronous GPU round
  trip under Skia's global lock).
