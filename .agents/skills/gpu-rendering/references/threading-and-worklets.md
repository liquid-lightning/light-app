# Threads, runtimes, and worklets

Read this before moving GPU work between threads, writing a worklet that
touches three.js, Skia or WebGPU, or debugging a crash, freeze, or
"undefined is not a function" on a worklet runtime.

## Contents
- The threads and what they cost
- Why three.js lives on a dedicated runtime here
- The display-driven frame driver
- Bundle Mode rules for three.js code
- What exists on the three.js runtime (measured)
- Crossing runtimes: what can and cannot travel
- Serializer registration order (Skia before WebGPU)
- Locks: devices and Skia's context
- Errors on worker runtimes

## The threads and what they cost

| Thread | Runs | Cost of GPU work here |
|---|---|---|
| Main JS runtime | React renders, effects, navigation, business logic, GC pauses | Frames stall behind React work and GC. `present()` blocks this thread. Simplest, and the only runtime with `fetch`, `TextDecoder` (polyfilled), `createImageBitmap`, `device.lost`. |
| Reanimated UI runtime | **On iOS this is the main thread**: UIKit, touches, gestures, Reanimated animations, every Skia view's present | **Avoid for GPU frame loops.** `getCurrentTexture()` can block in `nextDrawable` and `present()` waits in `WaitForCommandsToBeScheduled`, all on the thread that scrolls and animates. Measured here: TypeGPU loops on the UI runtime → UI 14 fps with a full-screen shader, ~55 fps with a few small ones. |
| Dedicated worklet runtime | Only what you schedule there | Isolated from both. Needs shims, cannot receive three.js objects, has no `fetch`/`TextDecoder`. |
| Skia render pool (native) | Replays `<Canvas>` recordings | Not yours to schedule; shares Skia's global lock. |

## Why three.js lives on a dedicated runtime here

`src/core/three/runtime.ts` creates one worklet runtime named `three` for every
scene. Rationale:
- Off the main thread: a heavy scene cannot drop UI frames by blocking.
- Off the JS thread: React commits and GC pauses cannot drop 3D frames
  (Software Mansion's Bundle Mode showcase: the dedicated thread "stays smooth
  even when the JS thread is busy").
- One runtime, many scenes: one copy of three.js in memory, one event loop.

The initializer (`installThreeEnvironment` + `installVsyncAnimationFrame`)
runs once when the runtime is created.

## The display-driven frame driver

Worker runtimes get a `requestAnimationFrame` polyfill that is a
`setTimeout(flush, animationQueuePollingRate)` (default 16 ms) — not tied to
the display, capped below 60 fps on a 120 Hz screen, and drifting.

`src/core/gpu/frame-driver.ts` replaces it on the `three` runtime (TypeGPU
scenes run on kit's `gpu-scenes` worker, to which kit relays display vsync
itself — `typegpu.md`):
- On the worker runtime, `requestAnimationFrame` only queues callbacks.
- On the UI thread, each mounted three.js view runs a Reanimated
  `useFrameCallback` that schedules **one** flush per display frame
  (`scheduleOnRuntimeWithId`), with the display timestamp.
- A `Synchronizable<boolean>` "in flight" flag coalesces: a slow frame drops
  display frames instead of queueing a backlog.
- The frame callback is only active while a view is visible, so when nothing
  is visible nothing flushes — and three's internal frame loop, which
  otherwise re-requests a frame forever, costs nothing.

Measured: 120 rendered frames per second per visible scene, UI at 120 fps,
worst UI frame 8 ms.

Trade-off to know: ticks come from the UI thread. If the UI thread itself
drops to 55 fps (e.g. other work blocking it), three renders at 55 too — its
work still runs off the main thread, but its pacing follows the display link
as seen by the UI thread. Fix the UI-thread work; do not switch back to the
timer polyfill.

## Bundle Mode rules for worklet code

`babel.config.js` enables Worklets Bundle Mode with `strictGlobal: true` (a
name a worklet uses without declaring it is read from the runtime it runs
on) and lists in `importForwarding.moduleNames` `typegpu`, `@typegpu/noise`,
`@typegpu/color`, `@typegpu/kit`, `three`, `three/webgpu`, `three/tsl` and
each `three/addons/…` file. Since worklets 0.14 a name matches only the exact
import specifier, so every subpath a worklet imports from needs its own
entry. `relativePaths: ['@typegpu/kit', 'scene.worklet.ts']` forwards
relative imports from files matched by path segment — this is how a TypeGPU
scene's `scene.worklet.ts` makes the worker load `scene.ts` whole (scene
files are not worklets; their imports need no entry). Rules that follow —
each one broke something here:

1. **Named imports only from three.** `import * as THREE from 'three/webgpu'`
   is not forwarded; the namespace is copied into the worklet by value and
   fails ("Cannot copy value of type `LoadingManager`").
2. **Every function that runs on the runtime is a `'worklet'`**: the scene
   factory, helpers it calls, and everything they return is created there.
3. **Declare a worklet before any worklet that calls it.** The plugin turns
   `function f() { 'worklet' }` into a non-hoisted binding captured when the
   caller's closure is built; a callee declared later in the file is
   captured as `undefined` and fails at runtime with
   `TypeError: undefined is not a function` (hit twice here: a helper below
   `startThreeScene`, and the dial painter below its scene factory). Typecheck
   and lint do not catch it.
4. **Module-level state is not shared across runtimes.** A worklet captures
   module variables by value when it is serialized. Keep runtime-side state on
   the runtime's `globalThis` (see `__threeScenes` in `scene-host.ts`).
5. **Scene factories are module-level constants.** The host restarts a scene
   whenever the factory identity changes.
6. After changing `babel.config.js`, restart Metro with `--clear`. HMR may
   report "Unable to resolve worklet with hash" — reload fully. Then
   **relaunch the app cold**: the `three` runtime outlives a JS reload and
   keeps the modules it loaded, so a newly forwarded import still fails as
   "Tried to synchronously call a Remote Function" until the process restarts
   (seen here with `RoomEnvironment`).

## What exists on the three.js runtime (measured)

Probed on device after the initializer ran, on the older stack (Hermes before
RN 0.88):

```
TextDecoder=undefined TextEncoder=function fetch=undefined
XMLHttpRequest=undefined createImageBitmap=undefined
FinalizationRegistry=undefined WeakRef=undefined
self=object GPURenderBundleEncoder=object
```

Consequences:
- three's loaders cannot fetch on this runtime. Load bytes on the JS thread
  (see `assets.md`).
- `TextDecoder` (needed by `GLTFLoader.parse`, `FileLoader` text) is missing:
  `fast-text-encoding` is installed on the main runtime only. Polyfill it on
  the runtime before parsing there, or parse on the JS thread and transfer
  plain data.
- `WeakRef` arrives in worklets 0.12. `FinalizationRegistry` was missing on
  that Hermes; Hermes V1 (RN 0.88) ships it, and three r187 instantiates it
  on every renderer init on device — no polyfill needed.
- `self` and `GPURenderBundleEncoder` exist only because
  `installThreeEnvironment()` installs them.

## Crossing runtimes: what can and cannot travel

Can cross (serialized):
- `GPUDevice`, `GPUCanvasContext` (react-native-webgpu's serializer), Skia
  objects including `SkGraphiteContext` (Skia's serializer).
- `Synchronizable` values (shared native state; `getDirty()` reads without a
  lock, `setBlocking()` writes with one).
- Plain data, `ArrayBuffer`s and typed arrays (copied).
- Worklet functions.

Cannot cross:
- three.js objects (scenes, meshes, materials, loaders). Build them on the
  runtime that renders them.
- Closures that are not worklets.

Do not re-cross GPU objects every frame. Since react-native-webgpu 0.10.3
each runtime keeps one wrapper per native object, but every crossing still
costs serialization; capture once.

## Serializer registration order

Both libraries register a Worklets custom serializer on import; Worklets
tries them in registration order. Up to react-native-webgpu 0.13 WebGPU's
predicate was structural (native state + `Symbol.toStringTag`) and also
matched Skia objects, so Skia had to register first. Since 0.14 the predicate
checks the native state's type natively and rejects Skia objects;
`src/core/gpu/install.ts` still imports `react-native-skia` first as a
safeguard and must stay the first import of `index.ts` (it also installs the
TextDecoder polyfill).

The serializer's helpers are captured by closure, so no runtime needs
anything installed for values to cross. Worklet runtimes still start without
`navigator.gpu`, the GPU flag constants and the WebGPU constructors: call
`installWebGPU()` on any runtime that uses them.

## Locks: devices and Skia's context

- A device from `requestDevice()` (and Skia's) has Dawn's implicit device
  synchronization: one mutex per device, taken by every call on it from any
  thread. "Coarse-grained locking, not a license for arbitrary concurrency."
- Skia also serializes all its submissions and presents through one global
  `DawnContext` mutex.
- So three.js on Skia's device contends with every Skia view. Use a dedicated
  device (`requestDedicatedGpuDevice()`) unless textures must be shared.
- Never share a `GPUCommandEncoder` across threads. Never drive one canvas
  context from two runtimes (`configure`, `getCurrentTexture`, `present` on one
  runtime).
- Open upstream: webgpu#455 (shared device across runtimes crashed before
  implicit sync became the default). Watch for it if you add more runtimes —
  the three runtime, the `gpu-scenes` worker, and the JS thread already
  share Skia's device.

## Errors on worker runtimes

- An exception escaping a worker runtime's event loop **aborts the app**
  (SIGABRT on the runtime's queue thread). Catch inside every scheduled task,
  promise chain, and frame callback (`scene-host.ts` and `frame-driver.ts` do).
- In development, an error thrown in a task scheduled with `scheduleOnRuntime`
  is reported with the **schedule-site stack** (the JS line that scheduled it),
  which makes it look like the JS call failed. Look inside the worklet.
- To see a worker-runtime error with its own stack, catch it there and send a
  string back with `scheduleOnRN(reporter, String(error) + error.stack)`.
  Do not send error objects that reference WebGPU host objects; stringify
  them first.
- `device.lost` and `uncapturederror` are delivered only on the main JS
  runtime — request devices there. Kit watches both on the JS thread for its
  scenes.
