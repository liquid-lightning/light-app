import type { MapScreen } from '../map-data'

/** The page a screen renders, readable: `app / Home / Lightning / Channels / List`. */
export function pageName(screen: MapScreen) {
  if (!screen.page) return 'Rendered in its route file'

  return screen.page
    .replace(/^src\/app-screens\//, '')
    .split('/')
    .filter(segment => segment !== 'screens')
    .join(' / ')
}
