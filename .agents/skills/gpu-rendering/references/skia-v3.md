# React Native Skia v3: how frames are made

Read this before writing or reviewing any Skia drawing, and whenever a Skia
view is slow, frozen, or blank. Package: `react-native-skia` (v3 renamed it
from `@shopify/react-native-skia`). Graphite on Dawn — the same Dawn build
react-native-webgpu links, which is what makes texture sharing possible.

## Contents
- Three ways Skia puts pixels on screen
- `<Canvas>` (declarative, retained mode)
- `SkiaGraphiteView` (imperative, any runtime)
- Offscreen surfaces and textures
- Threads and locks
- Animating: what to use, what to avoid
- Pausing
- Many canvases
- Resolution, color, 120 Hz
- Known issues worth knowing

## Three ways Skia puts pixels on screen

| Surface | Who records | Who presents | Back-pressure | Use for |
|---|---|---|---|---|
| `<Canvas>` | JS thread, once per React commit; UI thread only writes animated values into the recording | Main thread at vsync, after a native render pool replays | Yes: at most one job in flight and one frame waiting per view | Almost everything: UI, vector, text, effects animated by shared values |
| `SkiaGraphiteView` | You, on any runtime (JS, UI, dedicated worklet runtime) | Main thread at the display link | **Yours**: every submitted recording is queued and replayed, never dropped; skip frames while `pendingFrames >= 2` | Frame-by-frame drawing driven from a runtime of your choice, e.g. three.js output (mode B) |
| Offscreen `SkSurface` | You, on the calling thread (thread-local recorder) | Nobody — you sample it | n/a | Snapshots, textures for three.js (mode C, `Skia.Surface.MakeFromGPUTexture`) |

## `<Canvas>`

From the docs ("How frames are produced"):
1. On every React commit, the JS thread records the drawing into a native
   display list.
2. When a Reanimated value used by the drawing changes, the UI thread writes
   the new value into the display list. It draws nothing.
3. A native thread pool replays the display list into a Graphite frame, at
   most once per presented frame.
4. The view presents on the next vsync.

Consequences:
- An animation frame costs no React render, no JS work, and no drawing on the
  UI thread. That is retained mode, and it is the fast path.
- **A React re-render re-records the whole scene on the JS thread.** Never
  animate by setting React state; pass shared values as props.
- A canvas with no animated values is drawn once (turned into an
  `SkPicture`) and keeps its frame for free.
- Use `select(sharedValue, key)` when one shared value drives several props:
  one subscription instead of several derived values.
- Immediate mode (Picture API, `useDerivedValue` returning a recorded
  picture) is for dynamic entity counts; it costs FFI per frame. Reuse one
  `PictureRecorder` and one `Paint`.

Layout: `useCanvasSize()` returns `{ size, onLayout }`; pass `onLayout` to the
`<Canvas>` (supported on native since 3.4.2). `onSize` is deprecated since
3.5. Views are no longer snapshotted by Skia (`makeImageFromView` was removed
in 3.6): use react-native-webgpu's `drawElementImageToTexture`.

## `SkiaGraphiteView`

```tsx
const ref = useRef<SkiaGraphiteViewRef>(null)
// after mount:
const ctx = ref.current!.getContext()        // measures the view synchronously
const canvas = ctx.beginRecording()          // in points
canvas.clear(Skia.Color('black'))            // the producer clears
// ...draw...
const recording = ctx.finishRecording()
ctx.submit(recording)                        // queued for the next display frame
recording.dispose()                          // the view keeps its own reference
```

Rules (docs + `RNSkGraphiteTarget.h`):
- One open recording per view at a time, on any runtime.
- Recordings are presented in order and **never dropped**. A hidden view (other
  tab, pushed screen, backgrounded app) never presents, so its queue only
  grows, then replays on the main thread when it shows — this froze the app
  here. **Gate recording on visibility.**
- Back-pressure is yours: skip a frame while `ctx.pendingFrames >= 2` (the
  budget `<Canvas>` uses). Without it a GPU-bound loop grows the queue, its
  latency, and its memory.
- `dispose()` every recording right after `submit()`, and the context itself
  when the view goes away. Left to the garbage collector, they keep the view's
  recorder (256 MB budget) and its caches alive on a runtime that, once idle,
  rarely collects.
- The context's `width`/`height` are points; GPU-backed images (WebGPU
  textures wrapped as `SkImage`) can be drawn from any runtime.
- Call `getContext()` only after layout: it measures the view at that moment.

## Offscreen surfaces and textures

- `Skia.Surface.MakeRaster(w, h)` draws on the CPU;
  `Skia.Surface.MakeOffscreen(w, h)` draws on the calling thread's recorder;
  `flush()` submits it.
- `Skia.Surface.MakeFromGPUTexture(texture)` draws into a WebGPU texture
  created on Skia's device with `RENDER_ATTACHMENT` (+ `TEXTURE_BINDING` to
  sample). Pass the `GPUTexture` (or its `nativePointer`). Call
  `surface.flush()` before WebGPU samples it. Dispose the surface before
  `texture.destroy()`.
- `Skia.Image.MakeFromGPUTexture(texture)` wraps a texture as an `SkImage`,
  zero-copy. The image AddRefs the texture; `texture.destroy()` frees it
  regardless, so dispose the image first.
- `Skia.Image.MakeGPUTextureFromImage(image)` draws an image into a new
  texture (no CPU wait since 3.9.2). Adopt the returned pointer exactly once
  with `adoptTexture()`.

## Threads and locks

- Render pool: `clamp(cores / 2, 2, 4)` threads ("RNSkia Render N"), one job
  per view at a time — views render in parallel.
- Present: main thread, one `CADisplayLink` per view, armed only while frames
  are queued; Fifo present plus `WaitForCommandsToBeScheduled`.
- **Every Skia GPU submission — every view's present, every offscreen flush on
  any thread — takes one global `DawnContext` mutex.** Skia's device also has
  Dawn's implicit device lock, which three.js/TypeGPU on the same device take
  too. Heavy GPU work on Skia's device competes with every Skia view.

## Animating: what to use, what to avoid

| Need | Use | Avoid |
|---|---|---|
| Animate props | Shared values as props, `useDerivedValue`, `select` | React state per frame |
| A clock | `useRenderClock(useRenderVisibility())` (`src/core/gpu`) | `useClock` — always on, cannot pause |
| Per-frame images | Create, publish and dispose on the **same** runtime (Skia's `useVideo` pattern), or wrap a texture once and draw it in a `SkiaGraphiteView` | A new `SkImage` per frame through a shared value from another runtime |
| Fixed sprites | Atlas (one draw call) | Hundreds of nodes each with its own animated value |

Why the per-frame image rule: each `SkImage` charges its full texture size to
the GC of every runtime that holds a JS wrapper of it, and `dispose()` only
clears the charge on the wrapper it is called on. A JS-thread image published
to a `<Canvas>` lands as a second wrapper on the UI runtime, which rarely
collects, so external memory grows by one texture per frame until Hermes
aborts (measured here: ~211 MB/s, OOM in seconds). The official
`useThreeScene` recipe follows exactly this pattern — do not copy it.

## Pausing

- No Skia API pauses a canvas. A canvas replays whenever an animated value it
  reads changes, so stop the values: `useFrameCallback(cb, false)` +
  `setActive(visible)`, packaged as `useRenderClock`.
- `useClock` is `useFrameCallback(cb)` with no handle: a mounted `useClock`
  keeps its canvas replaying on hidden tabs and in the background.
- Idle canvases cost nothing per vsync: the display link pauses when nothing is
  queued.

## Many canvases

Each view: a `CAMetalLayer`, a Dawn surface, a display link, a Reanimated
mapper if animated, and for `SkiaGraphiteView` its own recorder. N animated
canvases = N presents and N global-lock acquisitions on the main thread per
vsync. Prefer fewer, larger canvases; pause off-screen ones; consider static
posters in long lists. Android: the default backing view is `TextureView`
(composited like any view, an extra copy and a frame of latency);
`android={{ backingView: 'SurfaceView' }}` is cheaper but ignores parent
transforms/clipping/z-order — never inside scroll views or animated containers.

## Resolution, color, 120 Hz

- Pixel density is process-wide `UIScreen.mainScreen.scale` (3 on iPhone Pro).
  No prop lowers a Skia view's resolution. To draw cheaper, render the content
  into a smaller offscreen surface or WebGPU texture and draw it scaled.
- Renders in Display P3 on wide-gamut Apple displays (the `colorSpace` prop
  overrides it); snapshots are always sRGB. `highBitDepth` doubles bytes on
  iOS (RGBA16F).
- Skia's display link sets no frame-rate range. iPhone needs
  `CADisableMinimumFrameDurationOnPhone = true` in Info.plist for >60 Hz
  (present in this repo).

## Known issues worth knowing

- First-use shader compilation blocks for tens–hundreds of ms (skia#3968);
  warm the effect up offscreen before it appears.
- Torn frame when a React commit and shared-value writes land in one JS task
  (skia#4097).
- Canvas stops presenting with an animated ancestor + layout animation +
  gesture (skia#4039).
- `makeImageSnapshot` with an invalid size aborts on iOS (skia#4029, #4103).
- Skia uses its own React renderer: React context does not reach components
  inside a `<Canvas>` unless re-injected. Hooks that read context —
  navigation (`useIsFocused`, so `useRenderVisibility`), theme, i18n — belong
  in the component that renders the `<Canvas>`; pass values or shared values
  down.
- Import `react-native-skia` before `react-native-webgpu` (see
  `threading-and-worklets.md` → serializer order).
