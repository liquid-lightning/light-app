# TypeGPU on this stack (mode E)

Read this before writing or changing a TypeGPU pipeline, shader, uniform, or
scene, and when an effect is slow, blank, or crashes on the scene worker.
Versions: typegpu 0.12, @typegpu/kit 0.1.1, @typegpu/noise / sdf / color,
unplugin-typegpu (Babel), react-native-webgpu 0.26.

TypeGPU and kit API questions: read the official skills linked in this repo
(version-matched to `node_modules`) — `.agents/skills/typegpu` and
`.agents/skills/typegpu-kit`. This file covers only what is specific to this
app.

## Contents
- Setup that must stay in place
- The scene host: `useGpuScene`
- A complete effect
- Still effects
- Shader rules
- Crossing to the scene worker
- Measured costs
- Interop with Skia and three.js
- Compute
- Open items

## Setup that must stay in place

- `babel.config.js` (`react-native-worklets/plugin`):
  - `unplugin-typegpu/babel` compiles `'use gpu'` functions to WGSL. Without
    it they reach the runtime as plain JavaScript and no shader is generated.
  - Bundle Mode with `strictGlobal: true`: a name a worklet uses without
    declaring it is read from the runtime it runs on (kit's worklets read
    `navigator.gpu` and the WebGPU constants there).
  - `importForwarding.moduleNames`: `typegpu`, `@typegpu/noise`,
    `@typegpu/color`, `@typegpu/kit` (plus the three entries). Since worklets
    0.14 a name matches only the exact import specifier: `typegpu` covers
    neither `typegpu/data` nor the scoped packages. A specifier a **worklet**
    imports from must be listed (then restart Metro with `--clear`).
  - `importForwarding.relativePaths: ['@typegpu/kit', 'scene.worklet.ts']`,
    matched by path segment. This is why each effect's wrapper file must be
    named exactly `scene.worklet.ts`: its relative import of `./scene` is then
    forwarded, so the worker loads `scene.ts` whole. Scene files are not
    worklets; their own imports need no entry.
  - Rename the `createScene` import in every wrapper
    (`import { createScene as createRipplesScene } from './scene'`). Bundle
    Mode names a worklet's file after a hash of its code, so wrappers that
    read the same share one file, and every one of them runs whichever scene
    was written to it last (seen here: Flow Field and SDF Metaballs both
    opened Oklab).
- `src/core/gpu/install.ts` stays the first import of `index.ts`
  (`react-native-skia` before `react-native-webgpu`).

## The scene host: `useGpuScene`

`src/core/gpu/use-gpu-scene.ts`:
`useGpuScene(createScene, options, { maxPixelRatio?, alphaMode?, active? })`
wraps kit's `useScene` (`@typegpu/kit/native/react`) and returns kit's
`{ canvas, scene, error }`. Spread `canvas` on react-native-webgpu's
`<Canvas>`.

What the app adds to kit:
- **One shared worker** for every scene: `worker({ name: 'gpu-scenes' })`
  from `@typegpu/kit/native/runtimes`. Kit's default makes a runtime per
  component, and worklets cannot destroy a runtime — every screen opening
  would leave one behind.
- **Skia's device** via `useGpuDevice()`; a device Skia replaced after a loss
  restarts the scene on it.
- `paused: !useRenderVisibility(active)` — focus, app state, `active`.
- Logs `error` (`[gpu] Scene stopped`).

What kit provides:
- Frames paced by the display (vsync relayed to the worker), off JS and off
  the main thread; pause on app background; resize without restarting.
- Pixel-ratio cap `maxPixelRatio` (default 2, never above the screen ratio).
- Device error watch on the JS thread (`uncapturederror`, `device.lost`). On a
  shared device any uncaptured error stops **every** kit scene.
- Present only after a frame took the canvas texture: a frame that never calls
  `surface.view(frame)` presents and submits nothing. This is how a scene
  skips a frame — there is no `frameloop` option or "return false".
- Teardown after the in-flight frame (`destroy?()` on the scene).
- `scene.send(fn, ...args)` / `run` — call a worklet on the scene runtime with
  the `Stage` (`{ scene, root, surface, loop }`).

## A complete effect

Three files per effect folder (see `Effects/components/FlowField/`,
`OklabRamp/`, `SdfMetaballs/`, `components/NoiseGradient/`):

```ts
// scene.ts — plain module, loaded whole on the worker
import type { Frame } from '@typegpu/kit/frames'
import type { Surface } from '@typegpu/kit/targets'
import { common, type TgpuRoot } from 'typegpu'
import * as d from 'typegpu/data'   // namespaces fine: not a worklet
import * as std from 'typegpu/std'

const Params = d.struct({ time: d.f32 })

export function createScene(root: TgpuRoot, surface: Surface, _options: object) {
  const params = root.createUniform(Params)
  const pipeline = root.createRenderPipeline({
    vertex: common.fullScreenTriangle,
    fragment: ({ uv }) => {
      'use gpu'
      const wave = std.sin(std.length(uv.sub(0.5)) * 40 - params.$.time * 3) * 0.5 + 0.5
      return d.vec4f(d.vec3f(wave * 0.3, wave * 0.6, wave), 1)
    },
    targets: { format: surface.format },
  })

  return {
    frame(frame: Frame) {
      params.write({ time: frame.time })
      pipeline
        .with(frame.encoder)
        .withColorAttachment({ view: surface.view(frame) })
        .draw(3)
    },
  }
}
```

```ts
// scene.worklet.ts — exact file name, renamed import (see Setup)
import { createScene as createRipplesScene } from './scene'

export const ripplesScene: typeof createRipplesScene = (root, surface, options) => {
  'worklet'
  return createRipplesScene(root, surface, options)
}
```

```tsx
// index.tsx
import { Canvas } from 'react-native-webgpu'
import { useGpuScene } from '@/core/gpu/use-gpu-scene'
import { ripplesScene } from './scene.worklet'

export function Ripples({ style, active }: Props) {
  // Smooth gradients: nothing a 1× buffer loses.
  const { canvas } = useGpuScene(ripplesScene, {}, { maxPixelRatio: 1, active })
  return <Canvas {...canvas} pointerEvents='none' style={style} />
}
```

Why each piece is the way it is:
- `createScene(root, surface, options) → { frame, destroy?, …methods }` runs
  once on the worker root: build uniforms and pipelines there.
- `frame.time` / `frame.dt` are seconds; `dt` is 0 on the first frame and the
  first after a pause.
- `surface.format` for targets — never a hard-coded `bgra8unorm` (Android
  prefers `rgba8unorm`). `surface.width/height` for size-dependent uniforms.
- `options` must be plain, crossable data (or `Synchronizable`s).

## Still effects

For content that does not animate (gradients, grain, backgrounds), draw only
when something changed; a frame that skips `surface.view(frame)` costs
nothing. `NoiseGradient/scene.ts`:

```ts
frame(frame) {
  const resized = surface.width !== drawnWidth || surface.height !== drawnHeight
  if (!changed && !resized && frame.dt > 0) return   // dt 0: first frame / after pause
  // … draw …
}
```

Props reach it through a `send` worklet in `scene.worklet.ts`:

```ts
export function setGradient({ scene }: Stage<NoiseGradientScene>, gradient: Gradient) {
  'worklet'
  scene.setGradient(gradient)
}
// index.tsx
const { canvas, scene } = useGpuScene(noiseGradientScene, gradient, {
  maxPixelRatio: PixelRatio.get(),  // drawn on change only: full ratio is cheap
  active,
})
useEffect(() => { scene?.send(setGradient, gradient) }, [scene, gradient])
```

Grain seeded per pixel (`randf.seed2(uv)`) stays fixed to the surface;
reseeding per frame reads as flicker.

## Shader rules

- `'use gpu'` functions are compiled at build time; anything they reference
  must be TypeGPU-understood (`d`, `std`, `@typegpu/*`, other `'use gpu'`
  functions, uniforms via `.$`).
- **Struct keys become WGSL identifiers**, so they must avoid WGSL reserved
  words — `from` is one (use `startColor`/`endColor`, not `from`/`to`).
- Namespace imports (`d`, `std`) are fine in shaders and in `scene.ts`; inside
  `'worklet'` functions (`scene.worklet.ts`, `send` worklets) use named
  imports (see `threading-and-worklets.md`).
- `common.fullScreenTriangle` + `draw(3)` covers the canvas with one triangle
  and no vertex buffer.
- Seed noise from stable inputs (uv, cell ids) unless it should change.
- **Pass mip levels as floats.** A shellless helper is specialised by the
  types at its call sites, so `sample(layer, uv, 0)` makes `level` an `i32`
  and `textureSampleLevel` on a float texture invalid WGSL. The pipeline is
  invalid and the draw does nothing (black canvas); on the shared device the
  uncaptured error also stops every kit scene. Write `d.f32(0)`.

## Crossing to the scene worker

- Pipelines and uniforms are built on the worker; nothing TypeGPU crosses at
  startup. Only `options` and `send` arguments cross: plain data, typed
  arrays, `Synchronizable`s, WebGPU objects (react-native-webgpu's
  serializer).
- Outside state read every frame (a gesture's progress): pass a
  `Synchronizable` in `options` and skip the draw when it did not change. The
  Duo transition does this with `progress` and `contentVersion`.
- GPU textures made on the JS thread cross through `send`. Duo
  (`DuoTransitionShowcase/…/DuoSurface/`): snapshots are written on the JS
  thread into a texture made with `getGpuRoot()` (Skia's device, the same one
  the scene uses), then `scene.send(setPages, pages)`; the scene owns the
  texture and destroys it when replaced and in `destroy()`.
- Snapshot live React Native views with react-native-webgpu's
  `device.queue.drawElementImageToTexture({ source: view }, { texture,
  origin: { z: layer }, size })` (main JS runtime only; the view needs
  `collapsable={false}` and a non-zero size), then `texture.generateMipmaps()`
  (needs the `render` usage). For raw pixels use `device.queue.writeTexture`
  (one call per layer and mip); TypeGPU's `texture.write(bytes)` cannot target
  an array layer and miscounts layers on mips above 0.
- A snapshot renders the views on the main thread, and `generateMipmaps()`
  rebuilds every layer. Start snapshots only after the screen's
  `transitionEnd` (not closing), and rebuild mips once per burst of writes, not
  per page: Duo's nine snapshots, each with a full mip rebuild, stuttered its
  opening transition (`use-page-snapshots.ts`).
- `device.popErrorScope()` promises never settled on either runtime here
  (measured on the old host), so error scopes cannot diagnose a silent draw;
  bisect the shader instead.

## Measured costs

Measured with the previous host (one draw per display frame on a dedicated
worklet runtime — the same model kit uses). The kit host is **not yet
measured on a device**. iPhone 16 Pro, dev build, per drawn frame:
- Encode (patch + draw) ~1–2 ms for a fullscreen pass; present ~0.3 ms.
- When the GPU is the bottleneck the time shows up waiting for a drawable:
  the full-screen noise shader at 1× spent ~4.3 ms per frame there and drew
  ~96 frames/s, while the UI stayed at 120.
- Two small animated effects visible together: 240 draws/s, UI 120 / 8 ms.

Why effects never draw from the UI runtime: `@typegpu/react`'s `useFrame`
(no longer a dependency) ran there and held the main thread ~830 ms of every
second with a full-screen shader (UI 14 fps), at 3× with no pause
(`performance.md`).

## Interop with Skia and three.js

Scenes render on Skia's device, so a texture TypeGPU renders into can, in
principle, be wrapped by Skia (`Skia.Image.MakeFromGPUTexture`, mode B
mechanics) or sampled by three (`ExternalTexture`, mode C mechanics), and the
same lifetime rules apply (`lifecycle-and-memory.md`). **Not exercised in
this repo yet** — verify on a device before relying on it. The reverse
direction (JS-thread texture → scene) is exercised by Duo (above).

## Compute

`root.createGuardedComputePipeline(...)` runs compute — inside a scene on the
worker root, or on the JS thread with `getGpuRoot()`.
`src/core/gpu/smoke-test.ts` is a minimal JS-thread example that creates its
own buffer and destroys only that. Never destroy a shared root or device.

## Open items

- Scenes render on Skia's device and share its lock (and its error watch:
  one uncaught error stops every scene). Passing a dedicated device
  (`requestDedicatedGpuDevice()`) as `device` would isolate them; JS-thread
  textures handed to such a scene would then have to be made on that device.
  Measure before and after if you do it.
- The kit host has not been measured on a device (see Measured costs).
