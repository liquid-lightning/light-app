import { layoutMap } from './layout-map'
import type { AppMap } from './map-data'

export type LoadedMap =
  | ({ status: 'ready'; map: AppMap } & ReturnType<typeof layoutMap>)
  | { status: 'missing' }

async function loadMap(): Promise<LoadedMap> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/map.json`)

  // Without the file, Vite's dev server answers with the HTML page instead.
  if (!response.ok || !response.headers.get('content-type')?.includes('json')) {
    return { status: 'missing' }
  }

  const map = (await response.json()) as AppMap

  return { status: 'ready', map, ...layoutMap(map.root) }
}

/** The map, laid out: loaded once, when the app starts. */
export const mapPromise = loadMap()
