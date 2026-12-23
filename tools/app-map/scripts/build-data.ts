/**
 * Writes the map's data to `public/data`, which is committed: the screenshots take a
 * simulator and a long capture run to make. The data is the mobile app's route tree (`apps/mobile/src/app`),
 * each screen with the Storybook stories of the page its route re-exports, and those stories'
 * screenshots from the latest capture run (`bun run storybook:screenshots` in apps/mobile,
 * which writes lossless PNGs to `tmp/screens/<time>`), re-encoded as WebP. The screenshots are
 * encoded once per capture run; later runs of this script only rewrite `map.json`.
 *   --screens <dir>  use this capture run instead of the latest
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'

import sharp from 'sharp'

import type { AppMap, MapEntry, MapFrame, MapGroup, MapScreen, MapStory } from '../src/map-data'

const REPO_ROOT = path.resolve(import.meta.dir, '../../..')
const MOBILE_ROOT = path.join(REPO_ROOT, 'apps/mobile')
const ROUTES_ROOT = path.join(MOBILE_ROOT, 'src/app')
const CAPTURES_ROOT = path.join(REPO_ROOT, 'tmp/screens')
const PUBLIC = path.resolve(import.meta.dir, '../public')
const OUT = path.join(PUBLIC, 'data')
const SCREENS_OUT = path.join(OUT, 'screens')
// Names the capture run the screenshots in SCREENS_OUT were encoded from.
const SCREENS_STAMP = path.join(SCREENS_OUT, '.capture-run')
// Sharp at the map's largest zoom on a 2x display, small enough to show every screen at once.
const THUMB_MAX_PX = 1100
// Lossy WebP at this quality keeps small UI text as sharp as the PNG, at about a fifth of its size.
const WEBP_QUALITY = 80
const ENCODE_CONCURRENCY = 8

// Expo Router's special files that render no screen.
const NOT_SCREENS: Record<string, true> = {
  '+native-intent': true,
  '+html': true,
  '+middleware': true,
}
const ROUTE_EXTENSIONS: Record<string, true> = { '.tsx': true, '.ts': true }
// A route file that only re-exports its page: `export { default } from '@/app-screens/…'`.
const PAGE_REEXPORT = /export\s*\{\s*default\s*\}\s*from\s*['"]@\/([^'"]+)['"]/
const NAVIGATORS: Record<string, true> = {
  NativeTabs: true,
  Tabs: true,
  Drawer: true,
  Slot: true,
  Stack: true,
}

type CaptureManifest = {
  generatedAt: string
  simulator: { name: string }
  stories: { id: string; name: string; importPath: string; frames: string[]; error?: string }[]
}

const { values: options } = parseArgs({ options: { screens: { type: 'string' } } })

async function latestCapture(): Promise<string | null> {
  const runs = await fs.readdir(CAPTURES_ROOT).catch(() => [])
  // Run directories are named by ISO time, so the last one sorted is the latest.
  const latest = runs
    .filter(run => /^\d{4}-/.test(run))
    .sort()
    .at(-1)

  if (!latest) return null

  const dir = path.join(CAPTURES_ROOT, latest)
  // A run in both appearances has a directory for each; the map shows the dark one.
  const dark = path.join(dir, 'dark')

  return (await Bun.file(path.join(dark, 'manifest.json')).exists()) ? dark : dir
}

/** The navigator a layout renders: its first JSX element naming one (`RootStack` counts as `Stack`). */
function layoutNavigator(source: string): string | null {
  for (const [, name] of source.matchAll(/<([A-Z]\w*)/g)) {
    if (NAVIGATORS[name]) return name
    if (name.endsWith('Stack')) return 'Stack'
  }

  return null
}

/** The URL of a route file relative to `src/app`: groups and a trailing `index` dropped. */
function routeUrl(file: string): string {
  const segments = file
    .replace(/\.tsx?$/, '')
    .split('/')
    .filter(segment => !/^\(.*\)$/.test(segment))

  if (segments.at(-1) === 'index') segments.pop()

  return `/${segments.join('/')}`
}

/** `index` first, then files, then folders, each by name. */
function entryOrder(a: string, b: string, aIsDir: boolean, bIsDir: boolean) {
  if (aIsDir !== bIsDir) return aIsDir ? 1 : -1
  if (a.startsWith('index.')) return -1
  if (b.startsWith('index.')) return 1

  return a.localeCompare(b)
}

async function readScreen(
  file: string,
  storiesByPage: Map<string, MapStory[]>,
): Promise<MapScreen> {
  const source = await fs.readFile(path.join(ROUTES_ROOT, file), 'utf8')
  const target = PAGE_REEXPORT.exec(source)?.[1]
  const page = target ? `src/${target}` : null

  return {
    kind: 'screen',
    id: file,
    url: routeUrl(file),
    page,
    stories: page ? (storiesByPage.get(page) ?? []) : [],
  }
}

/**
 * The route tree under a directory. A folder without a `_layout` holding a single entry is
 * left out: its entry takes its place.
 */
async function readDirectory(
  dir: string,
  storiesByPage: Map<string, MapStory[]>,
): Promise<MapEntry> {
  const entries = await fs.readdir(path.join(ROUTES_ROOT, dir), { withFileTypes: true })
  const sorted = entries.toSorted((a, b) =>
    entryOrder(a.name, b.name, a.isDirectory(), b.isDirectory()),
  )
  const children: MapEntry[] = []
  let navigator: string | null = null

  for (const entry of sorted) {
    const file = path.posix.join(dir, entry.name)
    const name = path.parse(entry.name).name

    if (entry.isDirectory()) {
      children.push(await readDirectory(file, storiesByPage))
    } else if (name === '_layout') {
      navigator = layoutNavigator(await fs.readFile(path.join(ROUTES_ROOT, file), 'utf8'))
    } else if (ROUTE_EXTENSIONS[path.extname(entry.name)] && !NOT_SCREENS[name]) {
      children.push(await readScreen(file, storiesByPage))
    }
  }

  if (!navigator && children.length === 1) return children[0]

  const group: MapGroup = { kind: 'group', id: dir, name: dir, navigator, children }

  return group
}

/**
 * Names each group by its path under the group above it, so a folder left out of the tree
 * still shows: `lightning/[chainId]` rather than `[chainId]`.
 */
function nameGroups(group: MapGroup, parentId: string | null): MapGroup {
  return {
    ...group,
    name: parentId === null ? 'app' : path.posix.relative(parentId, group.id),
    children: group.children.map(child =>
      child.kind === 'group' ? nameGroups(child, group.id) : child,
    ),
  }
}

async function runConcurrently(tasks: (() => Promise<void>)[], limit: number) {
  const queue = [...tasks]
  const worker = async () => {
    for (let task = queue.shift(); task; task = queue.shift()) await task()
  }

  await Promise.all(Array.from({ length: limit }, worker))
}

/** Encodes one screenshot as the map's full-size WebP and its thumbnail. */
async function encodeScreenshot(source: string, full: string, thumb: string) {
  const image = sharp(source)

  await fs.mkdir(path.dirname(full), { recursive: true })
  await Promise.all([
    image.clone().webp({ quality: WEBP_QUALITY }).toFile(full),
    image
      .clone()
      .resize({ width: THUMB_MAX_PX, height: THUMB_MAX_PX, fit: 'inside' })
      .webp({ quality: WEBP_QUALITY })
      .toFile(thumb),
  ])
}

/** Reads a capture run's stories and, unless they already are, encodes its screenshots. */
async function readCapture(dir: string) {
  const manifest = (await Bun.file(path.join(dir, 'manifest.json')).json()) as CaptureManifest
  const run = path.relative(CAPTURES_ROOT, dir)
  const stamp = Bun.file(SCREENS_STAMP)
  const encoded = (await stamp.exists()) && (await stamp.text()) === run
  const storiesByPage = new Map<string, MapStory[]>()
  const encodes: (() => Promise<void>)[] = []

  for (const story of manifest.stories) {
    const page = path.posix.dirname(story.importPath.replace(/^\.\//, ''))
    const frames: MapFrame[] = story.frames.map(frame => {
      const base = path.posix.join('data/screens', story.id, path.parse(frame).name)
      const full = `${base}.webp`
      const thumb = `${base}.thumb.webp`

      encodes.push(() =>
        encodeScreenshot(path.join(dir, frame), path.join(PUBLIC, full), path.join(PUBLIC, thumb)),
      )

      return { thumb, full }
    })

    storiesByPage.set(page, [
      ...(storiesByPage.get(page) ?? []),
      { id: story.id, name: story.name, frames },
    ])
  }

  if (!encoded) {
    await fs.rm(SCREENS_OUT, { recursive: true, force: true })
    await runConcurrently(encodes, ENCODE_CONCURRENCY)
    // Written last: an interrupted run encodes everything again next time.
    await Bun.write(SCREENS_STAMP, run)
    console.log(`Encoded ${encodes.length} screenshots from ${run}`)
  }

  return {
    capture: { generatedAt: manifest.generatedAt, device: manifest.simulator.name },
    storiesByPage,
  }
}

function screensOf(entry: MapEntry): MapScreen[] {
  return entry.kind === 'screen' ? [entry] : entry.children.flatMap(screensOf)
}

async function main() {
  const captureDir = options.screens ? path.resolve(options.screens) : await latestCapture()

  await fs.mkdir(OUT, { recursive: true })

  // Without a capture run the map would lose every screenshot the committed data has.
  if (!captureDir) {
    throw new Error(
      'No capture run in tmp/screens: run `bun run storybook:screenshots` in apps/mobile first',
    )
  }

  const { capture, storiesByPage } = await readCapture(captureDir)
  const tree = await readDirectory('', storiesByPage)
  const root = nameGroups(
    tree.kind === 'group'
      ? tree
      : { kind: 'group', id: '', name: '', navigator: null, children: [tree] },
    null,
  )
  // No build time in it: the committed map changes only when the routes or the capture run do.
  const map: AppMap = { capture, root }
  const screens = screensOf(root)
  const routedPages = new Set(screens.map(screen => screen.page))
  const unrouted = [...storiesByPage.keys()].filter(page => !routedPages.has(page))
  const withoutStories = screens.filter(screen => screen.stories.length === 0)

  // Indented, so a change to the committed map reads as a diff.
  await Bun.write(path.join(OUT, 'map.json'), `${JSON.stringify(map, null, 2)}\n`)

  console.log(
    `${screens.length} screens, ${[...storiesByPage.values()].flat().length} stories`,
    `from ${path.relative(REPO_ROOT, captureDir)}`,
  )

  if (withoutStories.length) {
    console.log(`Screens without stories: ${withoutStories.map(screen => screen.url).join(', ')}`)
  }

  if (unrouted.length)
    console.warn(`Stories whose page no route re-exports: ${unrouted.join(', ')}`)
}

await main()
