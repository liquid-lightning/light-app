# Modes A–D in depth (three.js and Skia)

Read this when choosing how a feature renders, or when implementing one mode.
Each mode lists what it is, when to use it, what it costs, a self-contained
recipe on `src/core`, and its traps. Mode E (TypeGPU / raw WebGPU) is in
`typegpu.md`.

## Contents
- The one question
- Mode A — three.js on its own WebGPU canvas
- Mode B — three.js inside Skia
- Mode C — a Skia drawing as a three.js texture
- Mode D — Skia alone
- Combining modes

## The one question

> Does Skia need to read pixels three.js drew, or three.js read pixels Skia
> drew?

- No → keep them apart. 3D goes on its own canvas (A); UI and 2D go in views
  or Skia canvases layered over or under it, composited by the OS.
- Skia reads three's pixels → B.
- three reads Skia's pixels → C.
- No 3D → D.

Overlaying UI on 3D is not "reading pixels". Blurring, masking, clipping,
shading, or color-grading the 3D image with Skia is.

## Mode A — three.js on its own WebGPU canvas

**What.** `WebGPURenderer` renders into a react-native-webgpu `<Canvas>`
(a native `CAMetalLayer`) and presents it. The OS composites it with every
other view.

**When.** The default for any 3D: model viewers, product configurators, games,
backgrounds, data visualization, full-screen or inline scenes.

**Cost.** Lowest: one render (plus three's output pass), one present, on a
device of its own — no Skia lock, no extra sampling pass.

**Recipe:**

```tsx
// scene.ts
import { BoxGeometry, Mesh, PerspectiveCamera, Scene /* named only */ } from 'three/webgpu'
import { fitDistance, type ThreeSceneFactory } from '@/core/three'

export const makeScene: ThreeSceneFactory = ({ size, renderer, device, pixelRatio }) => {
  'worklet'
  const scene = new Scene()
  const camera = new PerspectiveCamera(40, size.width / size.height, 0.1, 50)
  // `fov` is vertical: fit the subject's bounding sphere on both axes, or a
  // distance that frames it at one aspect ratio crops it at a narrower one.
  camera.position.set(0, 0, fitDistance(camera, 2))
  // ...build...
  return {
    scene,
    camera,
    update: (seconds, delta) => { /* animate */ },
    dispose: () => { /* geometry/material/texture .dispose() */ },
  }
}

// index.tsx
import { Canvas } from 'react-native-webgpu'
import { useThreeCanvas } from '@/core/three'

const { ref, onLayout, invalidate } = useThreeCanvas(makeScene, {
  pixelRatio: 2,          // default min(screen, 2)
  renderer: { antialias: true },
  frameloop: 'always',    // or 'demand' + invalidate()
  active: isOnScreen,     // optional extra visibility condition
  device: 'dedicated',    // default; 'skia' only for mode C
})
return <Canvas ref={ref} onLayout={onLayout} style={{ flex: 1 }} />
```

**Layering UI.** Put React Native views or a Skia `<Canvas>` above/below with
absolute positioning. A static Skia overlay is recorded once and costs nothing
per frame. Transparent 3D canvas:
`renderer: { alpha: true }` + transparent scene background. The Android
`TextureView` default is translucent; `android={{ opaque: true }}` declares
an opaque canvas.

**Traps.**
- `present()` is mandatory and synchronous; the host calls it.
- The drawing buffer is not scaled to the pixel ratio unless set; the host
  sets it from layout × `pixelRatio`.
- Android: `android={{ backingView: 'SurfaceView' }}` is faster but ignores
  parent transforms, clipping, rounded corners — keep the default
  `TextureView` inside animated or clipped containers.
- R3F (`@react-three/fiber`) needs its `react-native` entry patched to the web
  build, `await gl.init()`, a `present()` wrapper around `gl.render`, and
  `dpr: 1` — and runs on the JS thread. Not wired here.

## Mode B — three.js inside Skia

**What.** three renders offscreen into a texture on Skia's device; the texture
is wrapped once as an `SkImage`; each frame a recording on a `SkiaGraphiteView`
draws that image and anything else Skia can draw.

**When.** Skia must process the 3D image:
- backdrop blur / frosted panels over the 3D
- clip paths, masks, rounded or shaped viewports with antialiased edges
- Skia runtime shaders (SkSL) or image filters over the frame
- 3D interleaved with Skia paths and text in one scene
- many small 3D renders composited into one Skia canvas

**Cost.** Highest:
- three's render + output pass, then Skia samples the result in its own
  pass: at least three full-screen passes per frame.
- Everything runs on Skia's device and contends with Skia's global lock and
  every Skia view.
- Present goes through Skia's main-thread display link.

**Recipe:**

```tsx
export const makeScene: ThreeSceneFactory<ThreeSkiaScene> = ({ size }) => {
  'worklet'
  // ...three scene...
  const paint = Skia.Paint() // Skia objects too: created once, on the runtime
  return {
    scene, camera, update,
    // view is in points; frame is three's output in pixels
    draw: (canvas, frame, view) => {
      canvas.drawImageRect(frame, Skia.XYWHRect(0, 0, frame.width(), frame.height()),
        Skia.XYWHRect(0, 0, view.width, view.height), paint)
      // ...Skia over/around it...
    },
    dispose,
  }
}

const { ref, onLayout } = useThreeSkiaView(makeScene)
return (
  <SkiaGraphiteView ref={ref} onLayout={onLayout} android={{ opaque: true }} style={{ flex: 1 }} />
)
```

Omit `draw` to just show the frame.

**Traps.**
- **Do not follow the upstream `useThreeScene` recipe** (new `SkImage` per frame
  into a shared value for a `<Canvas>`): UI-runtime OOM in seconds.
- A hidden `SkiaGraphiteView` queues every recording forever; the host gates on
  visibility — never bypass it.
- The recording canvas does not clear itself: draw the full frame each time.
- `precompile` (compileAsync) left the output black on Skia's device.

**Alternative inside three.** Some effects never need Skia: TSL
`backdropNode`/`viewportSharedTexture` (with `antialias: false`) and three's
`RenderPipeline` post-processing can blur or grade inside mode A. Prefer them
when Skia's drawing model adds nothing.

## Mode C — a Skia drawing as a three.js texture

**What.** Skia draws straight into a WebGPU texture on Skia's device
(`Skia.Surface.MakeFromGPUTexture`); three samples the same texture through
an `ExternalTexture`.

**When.** 2D content on 3D surfaces: text and labels, watch faces and gauges,
charts, UI panels, procedural patterns, signage, anything Skia draws better
than a shader or an image file.

**Cost.** Low if the texture is redrawn only when its content changes; a
Skia draw + flush per change. The scene must render on Skia's device, so it
shares Skia's lock — choose `device: 'skia'`.

**Recipe:**

```ts
import { createSkiaTexture, type ThreeSceneFactory } from '@/core/three'

export const makeScene: ThreeSceneFactory = ({ device, size }) => {
  'worklet'
  const label = createSkiaTexture(device, { width: 512, height: 512 })
  const material = new MeshStandardNodeMaterial()
  material.colorNode = label.colorNode   // not material.map: upside down and no sRGB decode
  let shown = -1
  return {
    scene, camera,
    update: () => {
      const minute = Math.floor(Date.now() / 60_000)
      if (minute !== shown) {             // draw only on change
        shown = minute
        label.draw(canvas => { /* Skia drawing in texture pixels, origin top-left */ })
      }
    },
    dispose: () => { material.dispose(); label.dispose() },
  }
}

useThreeCanvas(makeScene, { device: 'skia' })   // or useThreeSkiaView (B + C)
```

**Feeding live app data into a scene** (prices, scores, user input). The scene
runs on another runtime, so React state cannot reach it, and restarting the
scene per update would rebuild everything. Share a `Synchronizable` and build
the factory once per component — stable identity, so the host never restarts:

```tsx
// scene.ts
export type PriceState = { version: number; values: number[] }

export const makePriceScene =
  (prices: Synchronizable<PriceState>): ThreeSceneFactory =>
  ({ device }) => {
    'worklet'
    const chart = createSkiaTexture(device, { width: 1024, height: 640 })
    let shownVersion = -1
    return {
      scene, camera,
      update: () => {
        const state = prices.getDirty()        // lock-free read, every frame
        if (state.version === shownVersion) return
        shownVersion = state.version
        chart.draw(canvas => drawChart(canvas, state.values))  // drawChart: a 'worklet' declared above
      },
      dispose: () => { material.dispose(); chart.dispose() },
    }
  }

// index.tsx
const [{ prices, makeScene }] = useState(() => {
  const prices = createSynchronizable<PriceState>({ version: 0, values: [] })
  return { prices, makeScene: makePriceScene(prices) }
})
useEffect(() => {
  prices.setBlocking(previous => ({ version: previous.version + 1, values }))
}, [prices, values])
const { ref, onLayout } = useThreeCanvas(makeScene, { device: 'skia' })
```

Do not create the `Synchronizable` at module level: module scope evaluates
again on every runtime, so each would get its own. This pattern has not been
run on a device in this repo yet — verify it, then remove this sentence.

**Traps.**
- The texture must live on Skia's device; on a dedicated device Skia cannot
  draw into it.
- **Orientation:** Skia's first row is the drawing's top; three's UVs put
  v = 1 at the top of a face because it flips images *on upload*, and a texture
  it never uploaded is not flipped. Sampling the raw texture shows the drawing
  upside down (seen here on the watch dial). `colorNode` samples with v
  flipped; if you write your own node, flip v too.
- **Color:** Skia writes sRGB-encoded pixels into a non-sRGB format; three only
  decodes sRGB *formats* automatically. `colorNode` decodes
  (`colorSpaceToWorking(SRGBColorSpace)`); `material.map` would not.
- `flush()` after drawing, before the next render (`draw()` does it).
- Dispose order: material, then `label.dispose()` (map → surface → texture).
- Paints, shaders, path builders: build once outside the draw callback.
- Text: `matchFont` / paragraphs on the three runtime are untested here.
- No mipmaps: thin lines shimmer at grazing angles; draw lines a little
  thicker than on screen.

## Mode D — Skia alone

**What.** 2D with Skia's `<Canvas>`: vector, text, images, gradients,
shaders (SkSL), image filters, blur, blend modes — no WebGPU code.

**When.** All 2D UI and effects.

**Cost.** Per animated frame: the UI thread writes shared values into the
recording; a native pool replays; main thread presents. No React render.

**Recipe:**

```tsx
function Orbit({ active }: { active?: boolean }) {
  const { size, onLayout } = useCanvasSize()                // not onSize
  // Outside the <Canvas>: Skia renders children with its own reconciler,
  // where navigation hooks (useRenderVisibility) have no context.
  const clock = useRenderClock(useRenderVisibility(active))  // pausable, unlike useClock
  return (
    <Canvas onLayout={onLayout}>
      <Rings size={size} clock={clock} />
    </Canvas>
  )
}
// inside Rings: const transform = useDerivedValue(() => [{ rotate: clock.value / 1000 }])
```

**Traps.** See `skia-v3.md`: retained vs immediate mode, `useClock`,
`onLayout`, many canvases, per-frame images, context inside `<Canvas>`.

## Combining modes

- **A + overlays**: the usual 3D screen — 3D canvas plus RN/Skia UI layers.
- **B + C**: a Skia-composited 3D view whose materials show Skia drawings —
  `useThreeSkiaView` + `createSkiaTexture` in the same factory.
- **A + D side by side**: independent; mind the total number of live surfaces.
- **A + E**: a TypeGPU effect behind or beside a three.js scene — separate
  canvases on separate runtimes, composited by the OS (`typegpu.md`).
- **Several scenes**: all share the one three runtime and its frame driver;
  each has its own renderer and resources.
- **Many surfaces**: every surface takes `active`; pause the ones off screen
  (`performance.md` → many live surfaces at once).
