# Lifecycle, visibility, and memory

Read this before creating or destroying any renderer, texture, Skia image or
surface, and whenever memory grows, the app is killed, or a screen freezes
when it reappears.

## Contents
- The renderer lifecycle (order matters)
- Visibility: nothing pauses on its own
- Pause versus dispose
- Texture and image lifetimes across Skia and WebGPU
- Hermes external memory: how GPU objects run a runtime out of memory
- Known leaks and upcoming traps
- Device loss

## The renderer lifecycle (order matters)

`src/core/three/scene-host.ts` implements this; follow the same order if you
ever drive a renderer by hand.

1. **Size the drawing buffer first.** A react-native-webgpu canvas is *not*
   scaled to the pixel ratio: set `canvas.width/height = layout × ratio` before
   the renderer reads them. Mode B: size the offscreen texture.
2. **Construct with the device**: `new WebGPURenderer({ canvas, context, device, ...options })`.
   Without `device`, three requests its own — out of reach for teardown and
   texture sharing. Never call `context.configure()` yourself; the renderer
   does.
3. **`await renderer.init()`** before the first `render()`. In r186 `render()`
   before init *throws*; the docs still say it warns. `setAnimationLoop()`
   awaits init for you.
4. Build the scene (after init: some loaders need the initialized backend,
   e.g. `ktx2Loader.detectSupport(renderer)`).
5. Optional: `renderer.compileAsync(scene, camera)` — but see the warning in
   `performance.md` (black output on Skia's device here).
6. Render on `renderer.setAnimationLoop(callback)`. Mode A: `context.present()`
   after every `render()`, on the same thread. Mode B: record and submit to
   the `SkiaGraphiteView`; no present.
7. **Teardown in reverse**:
   - `renderer.setAnimationLoop(null)`
   - dispose the scene's geometries, materials, textures, render targets
   - `renderer.dispose()` — this, not `setAnimationLoop(null)`, stops three's
     internal frame loop, whose callback otherwise roots the whole renderer
   - dispose Skia images/surfaces that wrap textures, and the Skia paints and
     filters the scene made (an idle runtime rarely collects garbage)
   - `texture.destroy()`
   - once `renderer.dispose()` resolves, release the output:
     `context.unconfigure()` for a WebGPU canvas, `graphite.dispose()` for a
     `SkiaGraphiteView`
8. **Never dispose a renderer while `init()` is pending.** Mark it stopped and
   tear down when init resolves (the host does this).

## Visibility: nothing pauses on its own

Things that keep rendering when you cannot see them:
- Native tabs keep every tab's screens mounted.
- A stack keeps the screen beneath a pushed screen mounted (during and after
  shared-element transitions).
- A WebGPU canvas keeps rendering offscreen when detached or backgrounded
  (react-native-webgpu falls back to an offscreen texture; the frame is just
  dropped).
- Skia's `useClock` never stops.
- Surfaces scrolled out of a `ScrollView` keep animating.

Measured here: three TypeGPU effects on a hidden tab cost ~70% of the main
thread while the user was on another tab.

For a `SkiaGraphiteView` it is worse than waste: a view that is not on screen
never presents and never drops recordings, so they queue and all replay on the
main thread when it shows — the app froze, then the OS killed it
(`cpu_resource`, 90 s of CPU in 104 s).

Use `useRenderVisibility(active?)` (`src/core/gpu`): screen focused AND app in
the foreground AND the caller's own condition (scrolled off, covered). The
three.js and TypeGPU hooks apply it automatically; pass `active` for the
caller's condition. For Skia, drive animations with
`useRenderClock(useRenderVisibility())`, called outside the `<Canvas>`.

Requires a navigation screen (`useIsFocused`).

## Pause versus dispose

| Situation | Do |
|---|---|
| Screen unfocused, app backgrounded, surface off screen | Pause: stop producing frames, keep GPU resources (fast resume). The hooks do this. |
| Component unmounts | Dispose everything (the hooks schedule `stopThreeScene`). |
| Layout size or factory changes | Restart (dispose, rebuild). |
| Memory pressure | Dispose hidden scenes; rebuild on return. Not automated yet. |

Paused scenes on the shared runtime cost no CPU: the frame driver stops
flushing when no view is visible.

## Texture and image lifetimes across Skia and WebGPU

From the Skia docs' lifetime rules, verified in source:
- **Same device.** Only textures created on `importDevice(Skia.getNativeDevice())`
  (`getGpuDevice()`) can be shared.
- **Dispose Skia objects before destroying the texture.** An `SkImage` or
  `SkSurface` holds its own reference, but `texture.destroy()` frees the GPU
  memory regardless of references.
- **Flush before sampling.** After Skia draws into a texture,
  `surface.flush()` before the WebGPU pass that samples it. Dawn executes
  command buffers in submission order, so flush-then-render is enough.
- **Adopt exported textures exactly once** (`adoptTexture(Skia.Image.MakeNativeTextureFromImage(img))`).
- `texture.nativePointer` is borrowed: keep the `GPUTexture` alive while the
  pointer is in use.

## Hermes external memory: how GPU objects run a runtime out of memory

Native objects report their native size to the Hermes GC of each runtime that
holds a JS wrapper of them (`setExternalMemoryPressure`). The GC only runs
when its own heap pressure says so.

- A texture-backed `SkImage` reports its full texture size — even a zero-copy
  wrap of a shared texture (`JsiSkImage.h`).
- One wrapper per runtime; publishing a JS-thread object to a shared value
  creates a second wrapper on the UI runtime, charged in full.
- `dispose()` clears the charge only on the wrapper you call it on.
- The UI runtime allocates little, so it rarely collects.

Result here: a new `SkImage` per frame published to a `<Canvas>` grew UI
external memory ~211 MB/s → `HadesGC::OldGen::allocSlow → oom` within 15–90 s.
The same class of bug: skia#3999, #4079; webgpu#445, #486 (fixed in 0.10.3).

Rules:
- Wrap a texture into an `SkImage` **once**; draw that image every frame
  (mode B host does this).
- If per-frame images are unavoidable, create, publish, and dispose them on
  the runtime that reads them (Skia's `useVideo` pattern).
- Measure: `HermesInternal.getInstrumentedStats().js_externalBytes` on *every*
  runtime involved (run it inside a worklet for worker/UI runtimes and send the
  number back).

## Known leaks and upcoming traps

- **three r184–r186 teardown leak** (webgpu#445): r186 includes #34327
  (`RenderObjects.dispose()`), not #34368 (texture dispose listeners). The RN
  WebGPU example clears the shared `QuadMesh` geometry listeners after
  `dispose()`; this repo has not needed it so far — watch
  `js_externalBytes` across repeated mount/unmount if you load many textures.
- **three r187** uses `WeakRef` + `FinalizationRegistry` (#34368). Resolved:
  Hermes V1 (RN 0.88) ships `FinalizationRegistry`, and r187 instantiates it
  on every renderer init on device without a polyfill.
- **react-native-worklets 0.10.4** reclaims iOS autoreleased memory on worklet
  threads; this repo is on 0.10.1. Upgrade if a long-running dedicated runtime
  grows.
- **Fast Refresh** can restart scenes mid-session; verify memory and frame
  counts after a full reload, not after HMR.

## Device loss

- Skia's device: Skia 3.13 replaces a lost device itself (`Skia.gpu.lost`,
  see `SkGpuInfo` in `react-native-skia/src/skia/types/Skia.ts`).
  `getGpuDevice()` / `getGpuRoot()` re-import on the next call;
  `useGpuDevice()` makes `useGpuScene`, `useThreeCanvas` (`device: 'skia'`)
  and `useThreeSkiaView` restart on the new device. Anything made on the old
  one (textures, Skia images) draws nothing and must be recreated.
- Kit scenes: kit watches `device.lost` / `uncapturederror` on the JS thread;
  an uncaptured error on the shared device stops every kit scene (`error`
  from `useGpuScene`, logged).
- Dedicated device (`requestDedicatedGpuDevice()`): requested on the main JS
  runtime (the only runtime that delivers `device.lost`); on loss the cached
  promise is dropped, so the next scene start requests a new device. Scenes
  already running on the lost device stop rendering until they restart.
