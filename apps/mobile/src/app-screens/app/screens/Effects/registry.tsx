import type { ComponentType } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'

import { NoiseGradient } from '@/app-screens/app/components/NoiseGradient'
import { CometTrace } from '@/app-screens/app/screens/Effects/components/CometTrace'
import { DuoTransitionShowcase } from '@/app-screens/app/screens/Effects/components/DuoTransitionShowcase'
import { FlowField } from '@/app-screens/app/screens/Effects/components/FlowField'
import { OklabRamp } from '@/app-screens/app/screens/Effects/components/OklabRamp'
import { SdfMetaballs } from '@/app-screens/app/screens/Effects/components/SdfMetaballs'
import { SkiaOnlyShowcase } from '@/app-screens/app/screens/Effects/components/SkiaOnlyShowcase'
import { SkiaTextureShowcase } from '@/app-screens/app/screens/Effects/components/SkiaTextureShowcase'
import { ThreeCanvasShowcase } from '@/app-screens/app/screens/Effects/components/ThreeCanvasShowcase'
import { ThreeInSkiaShowcase } from '@/app-screens/app/screens/Effects/components/ThreeInSkiaShowcase'

export type EffectSurfaceProps = {
  style?: StyleProp<ViewStyle>
}

export type EffectDefinition = {
  /** Matches the `[effectId]` path segment, so it must stay URL-safe. */
  id: string
  title: string
  tagline: string
  description: string
  packages: readonly string[]
  Surface: ComponentType<EffectSurfaceProps>
}

/**
 * The effect catalogue.
 *
 * This is what makes `/effects/[effectId]` a resource rather than a folder of
 * screens: the URL carries an id, and the id resolves through this map. Adding
 * an effect is one entry here — no new route, no navigator change.
 */
export const EFFECTS: readonly EffectDefinition[] = [
  {
    id: 'duo-transition',
    title: 'Duo Transition',
    tagline: 'A page turned over a hinge as frosted glass',
    description:
      'The page transition from the iPhone Duo launch, over stock photos from Unsplash and one page of ordinary controls. Each page is hinged down the middle; between two pages its right half lifts and turns over onto the left as a pane of frosted glass. The pictures never ride on the glass — they stay put, and the glass only decides which one shows through and how soft it is: a ray from the eye finds the leaf for every pixel, and the picture beneath is blurred and dimmed by the leaf\u2019s height above the page. Pages are ordinary live views at rest — the switch and buttons work; a turn is drawn by one TypeGPU pass from a snapshot of every page, retaken when a photo finishes loading or a control changes.',
    packages: [
      'typegpu',
      'react-native-webgpu',
      'react-native-skia',
      'react-native-reanimated-carousel',
      'expo-image',
    ],
    Surface: DuoTransitionShowcase,
  },
  {
    id: 'noise-gradient',
    title: 'Noise Gradient',
    tagline: 'Static ramp with per-pixel grain',
    description:
      'A diagonal ramp with grain seeded from each pixel\u2019s own coordinates, so the pattern is fixed to the surface. Drawn once rather than every frame — there is nothing to animate, and grain that resamples per frame reads as flicker rather than texture.',
    packages: ['@typegpu/noise'],
    Surface: ({ style }) => <NoiseGradient from='#4c1d95' to='#0f172a' style={style} />,
  },
  {
    id: 'sdf-metaballs',
    title: 'SDF Metaballs',
    tagline: 'Signed distance fields fused with a smooth union',
    description:
      'Five orbiting discs combined with `opSmoothUnion`, so they merge and separate like liquid instead of overlapping. Shading follows the distance field itself, which keeps the seams between fusing balls visible.',
    packages: ['@typegpu/sdf'],
    Surface: SdfMetaballs,
  },
  {
    id: 'flow-field',
    title: 'Flow Field',
    tagline: 'Perlin noise read as direction, not height',
    description:
      'Every pixel walks backwards along a noise-driven direction field for twelve steps. Neighbouring pixels caught in the same current travel together, and that shared path is what draws the streamlines.',
    packages: ['@typegpu/noise'],
    Surface: FlowField,
  },
  {
    id: 'oklab-ramp',
    title: 'Oklab vs sRGB',
    tagline: 'Why interpolating colour in sRGB is wrong',
    description:
      'Both halves ramp between identical endpoints. The top interpolates raw sRGB and sags through a desaturated grey at the midpoint; the bottom converts to Oklab first and holds its chroma the whole way across.',
    packages: ['@typegpu/color'],
    Surface: OklabRamp,
  },
  {
    id: 'comet-trace',
    title: 'Comet Trace',
    tagline: 'A Skia path measured and trimmed every frame',
    description:
      'A comet riding a spirograph curve \u2014 the line a pen draws when a wheel of radius three rolls inside a ring of radius five. The tail is the same path trimmed to a moving window, stacked in tapering widths and blended additively so it brightens towards the head, and the head is placed by measuring the path rather than re-deriving the curve.',
    packages: ['react-native-skia'],
    Surface: CometTrace,
  },
  {
    id: 'three-canvas',
    title: 'three.js on a WebGPU canvas',
    tagline: 'Mode A — 3D on a layer of its own, the default',
    description:
      'Two thousand boxes ripple out from the centre in a single draw call: one instanced mesh, placed and lifted by its vertex shader. three.js renders on a GPU device of its own, off the JS and UI threads, and presents straight to the canvas. The vignette and brackets on top are a separate Skia canvas the OS composites — drawn once, sharing nothing with three. Putting UI over 3D never needs the two libraries to touch.',
    packages: ['three', 'react-native-webgpu', 'react-native-skia'],
    Surface: ThreeCanvasShowcase,
  },
  {
    id: 'three-in-skia',
    title: 'three.js in Skia',
    tagline: 'Mode B — a 3D frame Skia draws, then processes',
    description:
      'A lit torus knot rendered by three.js on the GPU device Skia draws with. Each frame lands in a texture Skia wraps as an image without copying a pixel, so Skia can treat the 3D render like any other picture \u2014 here a frosted band blurs whatever passes behind it, a post-process three.js itself never runs. Use this path only when Skia must read the 3D pixels.',
    packages: ['three', 'react-native-skia', 'react-native-webgpu'],
    Surface: ThreeInSkiaShowcase,
  },
  {
    id: 'skia-texture',
    title: 'Skia on a 3D surface',
    tagline: 'Mode C — a Skia drawing as a three.js texture',
    description:
      'A watch dial drawn by Skia dresses every face of a rounded cube. Skia draws straight into the texture three.js samples, with no copy, so text, paths, and charts can live on 3D surfaces. The dial is redrawn once a second, when the time changes, rather than every frame \u2014 the texture keeps its pixels in between.',
    packages: ['three', 'react-native-skia', 'react-native-webgpu'],
    Surface: SkiaTextureShowcase,
  },
  {
    id: 'skia-orbits',
    title: 'Skia alone',
    tagline: 'Mode D — retained mode, paused when hidden',
    description:
      'Three rings of glowing dots, each turned by a single animated transform. The scene is recorded once; every frame only writes three rotation values into that recording, with no React render and no drawing on the UI thread. Its clock stops whenever the screen is out of sight, so the canvas stops replaying too.',
    packages: ['react-native-skia', 'react-native-reanimated'],
    Surface: SkiaOnlyShowcase,
  },
]

export function findEffect(effectId: string | undefined) {
  return EFFECTS.find(effect => effect.id === effectId)
}
