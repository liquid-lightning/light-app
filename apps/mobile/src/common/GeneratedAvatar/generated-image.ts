import { Avatar, Style } from '@dicebear/core'
import constellation from '@dicebear/styles/constellation.json'
import glass from '@dicebear/styles/glass.json'
import identicon from '@dicebear/styles/identicon.json'
import marbles from '@dicebear/styles/marbles.json'
import rings from '@dicebear/styles/rings.json'
import shapeGrid from '@dicebear/styles/shape-grid.json'
import shapes from '@dicebear/styles/shapes.json'
import squircles from '@dicebear/styles/squircles.json'
import stripes from '@dicebear/styles/stripes.json'
import triangles from '@dicebear/styles/triangles.json'
import waves from '@dicebear/styles/waves.json'
import weave from '@dicebear/styles/weave.json'

import type { AvatarStyle } from '@/store/modules/avatar-style'

/** The styles that draw an image; `initials` is text. */
export type ImageStyle = Exclude<AvatarStyle, 'initials'>

// DiceBear's abstract styles (CC0) in the app's restrained palette: Current Blue and its
// neighbours, and zinc. Raw values, like the QR code's: the images are SVG, outside the theme's
// classes.
const BLUES = ['#0485f7', '#2f6fe0', '#4b5fd1', '#1c8fc4', '#3a7bd5', '#5a8fe8']
const ZINCS = ['#3f3f46', '#52525b', '#71717a', '#a1a1aa']
const DEEP = ['#1e3a5f', '#1f2a44', '#27272a', '#243b53', '#312e81', '#3f3f46']
const PALE = ['#dbeafe', '#e4e4e7', '#c7d8f5', '#d4d4d8']
const ALL = [...BLUES, ...ZINCS]
const LIGHT = [...PALE, ...BLUES]

type Drawing = { definition: unknown; colors: Record<`${string}Color`, string[]> }

const DRAWINGS: Record<ImageStyle, Drawing> = {
  constellation: {
    definition: constellation,
    colors: { backgroundColor: DEEP, constellationColor: PALE },
  },
  glass: { definition: glass, colors: { backgroundColor: BLUES } },
  identicon: { definition: identicon, colors: { rowColor: ALL } },
  marbles: {
    definition: marbles,
    colors: {
      backgroundColor: PALE,
      blendColor: BLUES,
      bloomColor: ['#ffffff'],
      inkColor: ['#18181b'],
      sphereColor: BLUES,
    },
  },
  rings: { definition: rings, colors: { ringColor: ALL } },
  'shape-grid': { definition: shapeGrid, colors: { backgroundColor: LIGHT } },
  shapes: {
    definition: shapes,
    colors: { backgroundColor: DEEP, shape1Color: BLUES, shape2Color: ZINCS, shape3Color: PALE },
  },
  squircles: { definition: squircles, colors: { backgroundColor: ALL } },
  stripes: { definition: stripes, colors: { backgroundColor: [...BLUES, ...PALE] } },
  triangles: { definition: triangles, colors: { backgroundColor: LIGHT } },
  waves: { definition: waves, colors: { backgroundColor: ALL } },
  weave: {
    definition: weave,
    colors: { backgroundColor: PALE, colorAColor: BLUES, colorBColor: ZINCS, colorCColor: BLUES },
  },
}

// Parsing a definition is the slow part, and a list draws many avatars in one style.
const parsedStyles = new Map<ImageStyle, Style>()

function styleOf(name: ImageStyle) {
  const parsed = parsedStyles.get(name) ?? new Style(DRAWINGS[name].definition)
  parsedStyles.set(name, parsed)

  return parsed
}

/** The SVG that stands for `seed`: the same seed always draws the same image. */
export function generatedImage(style: ImageStyle, seed: string, size: number): string {
  return new Avatar(styleOf(style), { seed, size, ...DRAWINGS[style].colors }).toString()
}
