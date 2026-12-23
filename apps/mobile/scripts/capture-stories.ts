/**
 * Screenshots every Storybook story on an iOS Simulator, scrolling each to its end, and the
 * states its input reaches (`capture-states.ts`).
 *
 * Start Storybook for the run (`bun run storybook:capture`), boot one iPhone simulator with
 * the dev client installed, then run `bun run storybook:screenshots`: it launches the dev
 * client on Storybook itself. The run has a Storybook channel of its own, so a Storybook open
 * at the same time does not get in its way. Options:
 *   --simulator <name|udid>    the simulator, when more than one iPhone is booted, or an iPad
 *   --metro <url>              the Storybook Metro (default http://localhost:8081; Expo moves
 *                              it to the next port when 8081 is taken)
 *   --story <text>             only the captures whose id contains the text; repeat it for
 *                              several. A state's id is `<story id>--<state>`.
 *   --appearance <light|dark|both>  the simulator's appearance for the run (default: as it is).
 *                              `both` switches it over each screen, much faster than two runs.
 *   --max-frames <n>           screenshots per story at most (default 8)
 *   --out <dir>                output directory (default tmp/screens/<time> at the repo root).
 *                              A run into an earlier run's directory replaces only what it
 *                              captures again.
 *
 * Each capture gets `<out>/<id>/01.png`, `02.png`, … (one per scroll; a state gets one), and
 * `<out>/manifest.json` lists them. With `--appearance both`, `<out>/light` and `<out>/dark`
 * are each such a directory.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'

import { createAgentDeviceClient, ensureDaemon } from 'agent-device'
import { $ } from 'bun'

import captureChannel from '../.rnstorybook/capture-channel.json'
import {
  GET_SCROLL_AREAS,
  SCROLL_AREAS,
  type ScrollArea,
  type ScrollAreas,
  SET_APPEARANCE,
  type SetAppearance,
  STORY_SHOWN,
  type StoryShown,
} from '../.rnstorybook/capture-protocol'
import { Env } from '../env'
import { openScreen, type Screen } from './capture-screen'
import { CAPTURE_STATES, type CaptureState, type CaptureStep } from './capture-states'

const STORYBOOK_CHANNEL = `http://localhost:${captureChannel.port}`
// The app opens a story within a second; the first one waits for the app to launch and load
// its bundle, which Metro may build from scratch.
const STORY_SHOWN_TIMEOUT_MS = 30_000
const FIRST_STORY_SHOWN_TIMEOUT_MS = 180_000
// A selection sent while the app is still connecting to the channel is lost: it is resent.
const STORY_SELECT_RESEND_MS = 3_000
const SERVER_START_TIMEOUT_MS = 20_000
const SCROLL_AREAS_TIMEOUT_MS = 5_000
const SESSION = 'storybook-screenshots'
const REPO_ROOT = path.resolve(import.meta.dir, '../../..')
// A story draws in steps (its page, then its header, tab bar or GPU canvas), and the screen
// can rest this long between two of them.
const STORY_QUIET_MS = 500
// After a tap, a scroll or a change of appearance nothing mounts from scratch.
const QUIET_MS = 300
// The share of the screen one scroll moves, the most agent-device takes.
const SCROLL_AMOUNT = 0.8
// A scroll that moved less than this share of its distance met the end of the page: one that
// did not still falls short of the distance.
const FULL_SCROLL = 0.6
// A scroll that moved the page by less than this, in points, showed nothing worth a screenshot.
const MIN_SCROLL = 44
// The most the tab bar and the safe area cover at the bottom of a scroll area, in points.
const MAX_BOTTOM_INSET = 100
// A story now and then mounts without drawing, and a tap now and then does not land: a failed
// capture runs again, the story mounted afresh.
const CAPTURE_ATTEMPTS = 3
// A transient state shows for under a second: the screen is recorded from just before its last
// step until this long after it.
const TRANSIENT_WINDOW_MS = 2000

const APPEARANCES = ['light', 'dark'] as const

type Appearance = (typeof APPEARANCES)[number]

type StoryIndexEntry = { type: string; id: string; title: string; name: string; importPath: string }

type Simulator = { name: string; udid: string }

/** A story as it is, or one of the states its input reaches. */
type Capture = { id: string; story: StoryIndexEntry; state?: CaptureState }

type CapturedStory = {
  /** The story's id, or `<story id>--<state>` for a state. */
  id: string
  storyId: string
  state?: string
  title: string
  name: string
  importPath: string
  frames: string[]
  error?: string
}

type Manifest = { generatedAt: string; simulator: Simulator; stories: CapturedStory[] }

/** Where the screenshots of one appearance go; null: the simulator's, as it is. */
type Output = { appearance: Appearance | null; dir: string }

const { values: options } = parseArgs({
  options: {
    simulator: { type: 'string' },
    metro: { type: 'string', default: 'http://localhost:8081' },
    story: { type: 'string', multiple: true },
    appearance: { type: 'string' },
    'max-frames': { type: 'string', default: '8' },
    out: { type: 'string' },
  },
})

// The dev client opened on the Storybook Metro, without its onboarding, floating tools
// button or dev menu over the screens.
const DEV_CLIENT_URL = `${Env.SCHEME}://expo-development-client/?${new URLSearchParams({
  url: options.metro,
  __expo_disable_onboarding: '1',
  __expo_disable_fab: '1',
  __expo_disable_auto_launch: '1',
})}`
const maxFrames = Number(options['max-frames'])
const storyFilters = options.story ?? []
const outDir = path.resolve(
  options.out ??
    path.join(REPO_ROOT, 'tmp/screens', new Date().toISOString().replace(/[:.]/g, '-')),
)
const outputs = ((): Output[] => {
  const { appearance } = options

  if (appearance === undefined) return [{ appearance: null, dir: outDir }]
  if (appearance === 'both') {
    return APPEARANCES.map(each => ({ appearance: each, dir: path.join(outDir, each) }))
  }

  const one = APPEARANCES.find(each => each === appearance)

  if (!one) throw new Error(`--appearance is light, dark or both, not "${appearance}"`)

  return [{ appearance: one, dir: outDir }]
})()
const stateDir = path.join(REPO_ROOT, 'tmp/agent-device-state')
const device = createAgentDeviceClient({ session: SESSION, stateDir })

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

const isWanted = (id: string) =>
  storyFilters.length === 0 || storyFilters.some(text => id.includes(text))

async function findSimulator(): Promise<Simulator> {
  const listed = (await $`xcrun simctl list devices booted -j`.json()) as {
    devices: Record<string, Simulator[]>
  }
  const booted = Object.values(listed.devices).flat()
  const matching = options.simulator
    ? booted.filter(each => each.udid === options.simulator || each.name === options.simulator)
    : booted.filter(each => each.name.startsWith('iPhone'))

  if (matching.length !== 1) {
    throw new Error(
      `Expected one booted iPhone simulator${options.simulator ? ` matching "${options.simulator}"` : ''}, found ${matching.length}. Boot one, or pick it with --simulator.`,
    )
  }

  return matching[0]
}

/** Fetches from a server that may still be starting. */
async function fetchOnceUp(url: string): Promise<Response> {
  const deadline = Date.now() + SERVER_START_TIMEOUT_MS

  for (;;) {
    const response = await fetch(url).catch(() => null)

    if (response?.ok) return response
    if (Date.now() > deadline) {
      throw new Error(
        `Nothing answers at ${url}: start Storybook with \`bun run storybook:capture\`, and name its Metro with --metro.`,
      )
    }

    await sleep(500)
  }
}

async function listStories(): Promise<StoryIndexEntry[]> {
  const response = await fetchOnceUp(`${STORYBOOK_CHANNEL}/index.json`)
  const index = (await response.json()) as { entries: Record<string, StoryIndexEntry> }

  return Object.values(index.entries).filter(entry => entry.type === 'story')
}

/** The stories and states the run captures, each story followed by its states. */
function planCaptures(stories: StoryIndexEntry[]): Capture[] {
  const storyIds = new Set(stories.map(story => story.id))

  for (const id of Object.keys(CAPTURE_STATES)) {
    if (!storyIds.has(id)) console.warn(`capture-states.ts names ${id}, which no story has`)
  }

  return stories.flatMap(story => [
    ...(isWanted(story.id) ? [{ id: story.id, story }] : []),
    ...(CAPTURE_STATES[story.id] ?? [])
      .map(state => ({ id: `${story.id}--${state.name}`, story, state }))
      .filter(capture => isWanted(capture.id)),
  ])
}

/** Storybook in the app, over the run's channel. */
async function connectToStorybook() {
  const channel = new WebSocket(STORYBOOK_CHANNEL.replace('http', 'ws'))

  await new Promise((resolve, reject) => {
    channel.addEventListener('open', resolve, { once: true })
    channel.addEventListener('error', reject, { once: true })
  })

  const send = (type: string, ...args: unknown[]) => channel.send(JSON.stringify({ type, args }))

  /** Resolves with the first `type` event `matches` takes, asking with `ask` until it comes. */
  function answer<T>(
    type: string,
    ask: () => void,
    { timeoutMs, matches = () => true }: { timeoutMs: number; matches?: (answer: T) => boolean },
  ) {
    return new Promise<T>((resolve, reject) => {
      const onMessage = (message: MessageEvent) => {
        const event = JSON.parse(String(message.data)) as { type?: string; args?: [T] }

        if (event.type !== type || !event.args || !matches(event.args[0])) return

        cleanup()
        resolve(event.args[0])
      }
      const resend = setInterval(ask, STORY_SELECT_RESEND_MS)
      const timeout = setTimeout(() => {
        cleanup()
        reject(new Error(`The app did not answer within ${timeoutMs / 1000} s (${type})`))
      }, timeoutMs)
      const cleanup = () => {
        clearInterval(resend)
        clearTimeout(timeout)
        channel.removeEventListener('message', onMessage)
      }

      channel.addEventListener('message', onMessage)
      ask()
    })
  }

  // The story on screen; null before the first one, when it is whichever the app opened on.
  let shownId: string | null = null
  // Another story rendered since the last selection, such as one a second run selected.
  let intruder: string | null = null

  channel.addEventListener('message', message => {
    const event = JSON.parse(String(message.data)) as { type?: string; args?: [StoryShown] }

    if (event.type !== STORY_SHOWN || !event.args) return

    const { storyId } = event.args[0]

    if (shownId !== null && storyId !== shownId) intruder = storyId
  })

  return {
    /** Mounts a story afresh and resolves once it is on screen. */
    async show(storyId: string) {
      const isFirst = shownId === null
      // The story on screen does not render again when selected: it is remounted. The first one
      // may be the one the app opened on.
      const events = (() => {
        if (isFirst) return ['setCurrentStory', 'forceRemount']

        return [shownId === storyId ? 'forceRemount' : 'setCurrentStory']
      })()
      let asked = 0

      shownId = storyId
      await answer<StoryShown>(
        STORY_SHOWN,
        () => {
          send(events[asked % events.length], { viewMode: 'story', storyId })
          asked += 1
        },
        {
          timeoutMs: isFirst ? FIRST_STORY_SHOWN_TIMEOUT_MS : STORY_SHOWN_TIMEOUT_MS,
          matches: shown => shown.storyId === storyId,
        },
      )
      // What rendered before it was the story it replaced.
      intruder = null
    },

    checkUndisturbed() {
      if (intruder !== null) {
        throw new Error(`Story ${intruder} rendered during the capture of ${shownId}`)
      }
    },

    async scrollAreas(): Promise<ScrollArea[]> {
      const { areas } = await answer<ScrollAreas>(SCROLL_AREAS, () => send(GET_SCROLL_AREAS), {
        timeoutMs: SCROLL_AREAS_TIMEOUT_MS,
      })

      return areas
    },

    setAppearance: (appearance: Appearance) =>
      send(SET_APPEARANCE, { appearance } satisfies SetAppearance),

    close: () => channel.close(),
  }
}

type Storybook = Awaited<ReturnType<typeof connectToStorybook>>

type Pixels = Awaited<ReturnType<Screen['sample']>>

/** The screen in every appearance of the run, switched in place. The simulator is in the first. */
function createPhotographer(screen: Screen, storybook: Storybook) {
  let current = outputs[0].appearance

  return {
    /**
     * Writes the settled screen as `file` of each output. The appearance the screen is in comes
     * first and the last one stays, so each is switched to once.
     */
    async shoot(targets: Output[], file: string, writes: Promise<unknown>[]) {
      const isCurrent = ({ appearance }: Output) => appearance === current
      const ordered = [
        ...targets.filter(isCurrent),
        ...targets.filter(target => !isCurrent(target)),
      ]

      for (const { appearance, dir } of ordered) {
        if (appearance && appearance !== current) {
          const changedFrom = await screen.sample()

          storybook.setAppearance(appearance)
          current = appearance
          await screen.settle({ quietMs: QUIET_MS, changedFrom })
        }

        const { written } = await screen.save(path.join(dir, file))

        writes.push(written)
      }
    },

    /** Puts the screen in the appearance of `output` before what cannot be switched under way. */
    use({ appearance }: Output) {
      if (!appearance || appearance === current) return

      storybook.setAppearance(appearance)
      current = appearance
    },
  }
}

type Run = {
  screen: Screen
  storybook: Storybook
  photographer: ReturnType<typeof createPhotographer>
}

/**
 * Whether an area may have more below. What the system keeps clear of the header moves the area
 * up from the start (an offset below 0); what it keeps clear at the bottom is not known, and an
 * area without the first has neither.
 */
const mayScroll = ({ offset, contentHeight, height }: ScrollArea) =>
  contentHeight - offset > height - (offset === 0 ? 0 : MAX_BOTTOM_INSET)

const frameName = (n: number) => `${String(n).padStart(2, '0')}.png`

/** Screenshots a story, then scrolls and screenshots until its end. */
async function captureStory(
  { screen, storybook, photographer }: Run,
  { id, story }: Capture,
  writes: Promise<unknown>[],
) {
  await storybook.show(story.id)

  let shown: Pixels = await screen.settle({ quietMs: STORY_QUIET_MS })
  let areas = await storybook.scrollAreas()
  let count = 1

  await photographer.shoot(outputs, path.join(id, frameName(count)), writes)

  let hasMore = areas.some(mayScroll)

  while (hasMore && count < maxFrames) {
    // Without the page's own appearance the comparison below would see only the switch.
    if (outputs.length > 1) shown = await screen.sample()

    const { pixels } = (await device.interactions.scroll({
      direction: 'down',
      amount: SCROLL_AMOUNT,
      postGestureStabilization: false,
    })) as { pixels: number }
    const scrolled = await screen.settle({ quietMs: QUIET_MS })

    if (screen.isSame(shown, scrolled)) break

    const before = areas

    areas = await storybook.scrollAreas()

    const moves = areas.map(({ offset }, i) => offset - (before[i]?.offset ?? offset))

    if (Math.max(...moves) > 0 && Math.max(...moves) < MIN_SCROLL) break

    shown = scrolled
    count += 1
    await photographer.shoot(outputs, path.join(id, frameName(count)), writes)

    // Past the content's end, stopped short of the scroll's distance: nothing is left below.
    hasMore = !areas.some(
      ({ offset, contentHeight, height }, i) =>
        moves[i] > 0 && moves[i] < pixels * FULL_SCROLL && offset + height > contentHeight,
    )
  }

  return Array.from({ length: count }, (_, i) => path.join(id, frameName(i + 1)))
}

async function runStep(step: CaptureStep) {
  if ('press' in step) {
    await device.interactions.press({ selector: step.press })
  } else if ('tapText' in step) {
    // A row and the text in it both match: a tap on either is the same.
    await device.interactions.find({
      locator: 'text',
      query: step.tapText,
      action: 'click',
      first: true,
    })
  } else if ('waitFor' in step) {
    await device.command.wait({ selector: `text="${step.waitFor}"`, timeoutMs: 5000 })
  } else {
    await device.interactions.fill({ selector: step.fill, text: step.text })
  }
}

/** Takes the story through a state's steps and screenshots the state. */
async function captureState(
  { screen, storybook, photographer }: Run,
  { id, story, state }: Capture & { state: CaptureState },
  writes: Promise<unknown>[],
) {
  const file = path.join(id, frameName(1))
  const open = async () => {
    await storybook.show(story.id)
    await screen.settle({ quietMs: STORY_QUIET_MS })
  }
  const run = async (steps: CaptureStep[]) => {
    for (const step of steps) {
      await runStep(step)
      if ('press' in step && step.settle) await screen.settle({ quietMs: QUIET_MS })
    }
  }

  if (!state.transient) {
    await open()
    await run(state.steps)
    await screen.settle({ quietMs: STORY_QUIET_MS })
    await photographer.shoot(outputs, file, writes)

    return [file]
  }

  // It is gone before the appearance could be switched over it: each one has its own.
  for (const output of outputs) {
    photographer.use(output)
    await open()
    await run(state.steps.slice(0, -1))

    const recording = await screen.record()

    try {
      await run(state.steps.slice(-1))
      await sleep(TRANSIENT_WINDOW_MS)

      const rest = await screen.settle({ quietMs: QUIET_MS })

      if (!(await recording.pick(rest, path.join(output.dir, file)))) {
        throw new Error(`State ${state.name} did not show: nothing after its last step had it`)
      }
    } finally {
      await recording.stop()
    }
  }

  return [file]
}

/** The manifest of an earlier run into the same directory, if there is one. */
async function readManifest(dir: string): Promise<Manifest | undefined> {
  const file = Bun.file(path.join(dir, 'manifest.json'))

  return (await file.exists()) ? ((await file.json()) as Manifest) : undefined
}

async function writeManifest(dir: string, simulator: Simulator, captured: CapturedStory[]) {
  const earlier = await readManifest(dir)
  const recaptured = new Set(captured.map(story => story.id))
  const manifest: Manifest = {
    generatedAt: new Date().toISOString(),
    simulator,
    stories: [...(earlier?.stories ?? []).filter(story => !recaptured.has(story.id)), ...captured],
  }

  await fs.writeFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2))
}

/** Empties the directories a capture writes into: an earlier run's files would pass for its own. */
async function clearCapture(id: string) {
  await Promise.all(
    outputs.map(({ dir }) => fs.rm(path.join(dir, id), { recursive: true, force: true })),
  )
}

async function main() {
  const startedAt = Date.now()
  const simulator = await findSimulator()
  const captures = planCaptures(await listStories())
  const captured: CapturedStory[] = []

  // An app opened before Metro answers stays on its error page.
  await fetchOnceUp(new URL('/status', options.metro).href)

  console.log(`${captures.length} captures on ${simulator.name}, into ${outDir}`)

  await Promise.all(outputs.map(({ dir }) => fs.mkdir(dir, { recursive: true })))
  await $`xcrun simctl status_bar ${simulator.udid} override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100`.quiet()

  const screen = await openScreen(simulator.udid, path.join(REPO_ROOT, 'tmp/capture'))
  const storybook = await connectToStorybook()
  const photographer = createPhotographer(screen, storybook)
  const run: Run = { screen, storybook, photographer }

  const [{ appearance }] = outputs

  if (appearance) {
    await $`xcrun simctl ui ${simulator.udid} appearance ${appearance}`.quiet()
  }

  try {
    await ensureDaemon({ stateDir })
    // A run cut short leaves its session, which would refuse a new one.
    await device.sessions.close().catch(() => {})
    await device.apps.open({
      app: Env.BUNDLE_ID,
      url: DEV_CLIENT_URL,
      relaunch: true,
      snapshot: false,
      postGestureStabilization: false,
      platform: 'ios',
      udid: simulator.udid,
    })

    for (const [i, capture] of captures.entries()) {
      const { id, story, state } = capture
      const entry: CapturedStory = {
        id,
        storyId: story.id,
        state: state?.name,
        title: story.title,
        name: state ? `${story.name}: ${state.name}` : story.name,
        importPath: story.importPath,
        frames: [],
      }

      for (let attempt = 1; attempt <= CAPTURE_ATTEMPTS; attempt += 1) {
        const writes: Promise<unknown>[] = []

        entry.error = undefined
        await clearCapture(id)
        await Promise.all(
          outputs.map(({ dir }) => fs.mkdir(path.join(dir, id), { recursive: true })),
        )

        try {
          entry.frames = state
            ? await captureState(run, { ...capture, state }, writes)
            : await captureStory(run, capture, writes)
          storybook.checkUndisturbed()
          await Promise.all(writes)
          break
        } catch (error) {
          entry.error = error instanceof Error ? error.message : String(error)
          entry.frames = []
          await Promise.allSettled(writes)
          await clearCapture(id)

          if (attempt < CAPTURE_ATTEMPTS) {
            console.log(`[${i + 1}/${captures.length}] ${id}: ${entry.error}; again`)
          }
        }
      }

      captured.push(entry)
      console.log(
        `[${i + 1}/${captures.length}] ${id}: ${entry.error ?? `${entry.frames.length} frame(s)`}`,
      )
    }
  } finally {
    storybook.close()
    await device.sessions.close().catch(() => {})
    await $`xcrun simctl status_bar ${simulator.udid} clear`.quiet().nothrow()
    await Promise.all(outputs.map(({ dir }) => writeManifest(dir, simulator, captured)))
  }

  const failed = captured.filter(story => story.error)
  const minutes = ((Date.now() - startedAt) / 60_000).toFixed(1)

  console.log(
    `Done in ${minutes} min: ${captured.length - failed.length} captured, ${failed.length} failed.`,
  )
}

await main()
