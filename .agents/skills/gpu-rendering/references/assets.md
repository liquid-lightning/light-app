# Loading models, textures, and environments

Read this before adding a `.glb`/`.gltf`, an HDR, a KTX2 texture, or any image
to a three.js scene. **Nothing in this file has been exercised in this repo
yet**. The facts below come from
the react-native-webgpu docs and examples, the Software Mansion Bundle Mode
showcase, and a probe of the three runtime. Verify on device before relying on
a path, then update this file.

## Contents
- The constraint: the three runtime cannot load anything
- Bundling assets
- Recommended path: load on JS, build on the three runtime
- Formats
- Textures drawn by Skia instead

## The constraint: the three runtime cannot load anything

Measured on the `three` runtime: `fetch`, `XMLHttpRequest`,
`createImageBitmap`, and `TextDecoder` are all undefined. three's loaders
(`GLTFLoader`, `TextureLoader`, `HDRLoader`, `FileLoader`) fetch URLs and decode
text/images, so they cannot run there as-is. three.js objects also cannot be
sent from the JS thread to the runtime.

## Bundling assets

- Add the extensions to Metro's `assetExts` in `metro.config.js` (`glb`,
  `gltf`, `hdr`, `ktx2` as needed), the way `withSqlFiles` extends
  `sourceExts`.
- Resolve a bundled file to a URL with
  `Image.resolveAssetSource(require('./model.glb')).uri`.
- Prefer self-contained `.glb`: release builds flatten asset names, which
  breaks a `.gltf`'s relative `.bin`/image references (RN WebGPU docs).
- Caveat: React Native's `GLTFLoader` cannot `new Blob([ArrayBuffer])`, so
  images *embedded* in a glb fail to decode (RN WebGPU `Retargeting.tsx`
  ships split `.gltf` + `.bin` + `.jpg` for that reason). Plan for external
  textures or decode them yourself.

## Recommended path: load on JS, build on the three runtime

1. On the JS thread: `fetch(uri)` → `ArrayBuffer` (and decode images to raw
   RGBA if you need them — `createImageBitmap` exists on the main runtime
   only; react-native-webgpu's accepts an ArrayBuffer).
2. Pass the bytes into the scene factory's closure or as plain data. Typed
   arrays and `ArrayBuffer`s cross runtimes by copy.
3. On the three runtime, inside the factory:
   - Parse with `GLTFLoader().parse(arrayBuffer, '', onLoad, onError)` —
     needs `TextDecoder` on the runtime, which is missing: polyfill it in the
     runtime first (`fast-text-encoding` installed on the main runtime only).
   - Or, as the Software Mansion showcase does, parse on JS into plain typed
     arrays (positions, normals, uvs, indices, skin data, raw RGBA texture
     bytes) and rebuild `BufferGeometry`/`DataTexture` on the runtime.
     `DataTexture` uploads with `writeTexture`, which crosses fine.
4. The factory may return a promise; the host waits for it before the first
   frame.

Alternative for asset-heavy scenes: render that scene on the JS thread instead
of the three runtime (the upstream examples' default), accepting JS-thread
jank risk. That needs a JS-thread host this repo does not ship yet.

## Formats

- Geometry: Meshopt/Draco + `gltf-transform` (quantize, weld, prune) cut
  download and parse time.
- Textures: KTX2 (Basis) uses 4–8× less GPU memory; call
  `ktx2Loader.detectSupport(renderer)` after `await renderer.init()`.
- Environments: HDR via `HDRLoader`, or bake lighting.
- Keep texture sizes to what the screen shows; a 4096² texture is 64 MB of
  RGBA8.

## Textures drawn by Skia instead

For text, labels, charts, UI panels, or generated patterns, draw them with
Skia straight into a GPU texture (`createSkiaTexture`, mode C) — no file, no
decode, no upload, redrawn only when the content changes.
