/**
 * The map's data, `public/data/map.json`, written by `scripts/build-data.ts`: the mobile
 * app's route tree, each screen with the Storybook stories of its page and their screenshots.
 * Image paths are relative to the site's base URL.
 */

export type MapFrame = {
  /** Downscaled JPEG the map shows. */
  thumb: string
  /** The screenshot as captured. */
  full: string
}

export type MapStory = {
  id: string
  name: string
  /** One screenshot per scroll position, top first. */
  frames: MapFrame[]
}

export type MapScreen = {
  kind: 'screen'
  /** Route file, relative to the app's `src/app`. */
  id: string
  /** The route's URL, groups dropped: `/lightning/[chainId]/channels`. */
  url: string
  /** The page directory the route re-exports (`src/app-screens/…`); null when it renders inline. */
  page: string | null
  stories: MapStory[]
}

export type MapGroup = {
  kind: 'group'
  /** Directory, relative to the app's `src/app`; empty for the root. */
  id: string
  name: string
  /** The navigator its `_layout` renders (`Stack`, `NativeTabs`…); null for a plain folder. */
  navigator: string | null
  children: MapEntry[]
}

export type MapEntry = MapGroup | MapScreen

export type AppMap = {
  /** The Storybook capture run the screenshots come from. */
  capture: { generatedAt: string; device: string }
  root: MapGroup
}
