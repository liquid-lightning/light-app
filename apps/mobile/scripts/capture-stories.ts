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
 *   --appearance <light|dark>  the simulator's appearance for the run (default: as it is)
 *   --max-frames <n>           screenshots per story at most (default 8)
 *   --settle-ms <ms>           wait after a story renders or a state's last step, before the
 *                              screen is checked (default 1200)
 *   --out <dir>                output directory (default tmp/screens/<time> at the repo root).
 *                              A run into an earlier run's directory replaces only what it
 *                              captures again.
 *
 * A screenshot is kept once the screen is drawn: not blank, and the same as the one before.
 * Each capture gets `<out>/<id>/01.png`, `02.png`, … (one per scroll; a state gets one), and
 * `<out>/manifest.json` lists them.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'

import { $ } from 'bun'
import sharp from 'sharp'

import captureChannel from '../.rnstorybook/capture-channel.json'
import { Env } from '../env'
import { CAPTURE_STATES, type CaptureState, type CaptureStep } from './capture-states'

const STORYBOOK_CHANNEL = `http://localhost:${captureChannel.port}`
// The app opens a story within seconds; the first one waits for the app to launch and load
// its bundle, which Metro builds from scratch after a restart.
const STORY_RENDER_TIMEOUT_MS = 30_000
const FIRST_STORY_RENDER_TIMEOUT_MS = 180_000
// A selection sent while the app is still connecting to the channel is lost: it is resent.
const STORY_SELECT_RESEND_MS = 3_000
const SESSION = 'storybook-screenshots'
const REPO_ROOT = path.resolve(import.meta.dir, '../../..')
// A scroll moves most of the screen; a page at its end changes only in small spots (a
// spinner, a ticking timer, the scroll indicator). Below this share of changed pixels, not
// counting the status bar band, the page did not move.
const MOVED_MISMATCH_PERCENT = 1
// The status bar and the Dynamic Island, which the simulator shows and hides on its own.
const STATUS_BAR_BAND_PERCENT = 7
// After a scroll has settled, the scroll indicator still fades out.
const SCROLL_INDICATOR_FADE_MS = 1000
// A story renders before its screen is painted (a GPU canvas, a sheet, a fade-in): the screen
// is screenshotted every so often until it is drawn, at most this long.
const DRAW_POLL_MS = 400
const DRAW_TIMEOUT_MS = 10_000
// A story now and then mounts without drawing, and a tap now and then does not land: a failed
// capture runs again, the story mounted afresh.
const CAPTURE_ATTEMPTS = 2
// A pixel whose channels each move by no more than this (0–255) has not changed: below it
// are the PNG encoder's rounding and the GPU scenes' dither.
const PIXEL_TOLERANCE = 16
// Below the status bar, a screen this even (standard deviation of each channel, 0–255) has
// nothing drawn on it; a corner glyph the simulator draws stays under it.
const BLANK_STDEV = 1
// A transient state shows for under a second: screenshots are taken back to back from just
// before its last step until this long after it.
const TRANSIENT_WINDOW_MS = 2000
// A screenshot shows the transient state when it differs by at least this share of pixels,
// in percent, from both the screen before the last step and the screen at rest after it. A
// spinner alone changes less.
const TRANSIENT_MIN_PERCENT = 0.2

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

const { values: options } = parseArgs({
  options: {
    simulator: { type: 'string' },
    metro: { type: 'string', default: 'http://localhost:8081' },
    story: { type: 'string', multiple: true },
    appearance: { type: 'string' },
    'max-frames': { type: 'string', default: '8' },
    'settle-ms': { type: 'string', default: '1200' },
    out: { type: 'string' },
  },
})

if (options.appearance !== undefined && !['light', 'dark'].includes(options.appearance)) {
  throw new Error(`--appearance is light or dark, not "${options.appearance}"`)
}

// The dev client opened on the Storybook Metro, without its onboarding, floating tools
// button or dev menu over the screens.
const DEV_CLIENT_URL = `${Env.SCHEME}://expo-development-client/?${new URLSearchParams({
  url: options.metro,
  __expo_disable_onboarding: '1',
  __expo_disable_fab: '1',
  __expo_disable_auto_launch: '1',
})}`
const maxFrames = Number(options['max-frames'])
const settleMs = Number(options['settle-ms'])
const storyFilters = options.story ?? []
const outDir = path.resolve(
  options.out ??
    path.join(REPO_ROOT, 'tmp/screens', new Date().toISOString().replace(/[:.]/g, '-')),
)
const manifestPath = path.join(outDir, 'manifest.json')
// agent-device refuses a state directory path with `..` in it.
const agentDeviceEnv = {
  ...process.env,
  AGENT_DEVICE_STATE_DIR: path.join(REPO_ROOT, 'tmp/agent-device-state'),
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

const isWanted = (id: string) =>
  storyFilters.length === 0 || storyFilters.some(text => id.includes(text))

/** Runs an agent-device command in the run's session and returns its `data`. */
async function agentDevice<T>(args: string[]): Promise<T> {
  const output = await $`bunx agent-device ${args} --session ${SESSION} --json`
    .env(agentDeviceEnv)
    .nothrow()
    .quiet()
  const result = JSON.parse(output.stdout.toString()) as
    | { success: true; data: T }
    | { success: false; error: { message: string; hint?: string } }

  if (!result.success) {
    throw new Error([result.error.message, result.error.hint].filter(Boolean).join(' '))
  }

  return result.data
}

async function findSimulator(): Promise<Simulator> {
  const listed = (await $`xcrun simctl list devices booted -j`.json()) as {
    devices: Record<string, Simulator[]>
  }
  const booted = Object.values(listed.devices).flat()
  const matching = options.simulator
    ? booted.filter(
        device => device.udid === options.simulator || device.name === options.simulator,
      )
    : booted.filter(device => device.name.startsWith('iPhone'))

  if (matching.length !== 1) {
    throw new Error(
      `Expected one booted iPhone simulator${options.simulator ? ` matching "${options.simulator}"` : ''}, found ${matching.length}. Boot one, or pick it with --simulator.`,
    )
  }

  return matching[0]
}

async function listStories(): Promise<StoryIndexEntry[]> {
  const response = await fetch(`${STORYBOOK_CHANNEL}/index.json`).catch(() => {
    throw new Error('Storybook is not running: start it with `bun run storybook:capture`.')
  })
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

async function connectToChannel(): Promise<WebSocket> {
  const channel = new WebSocket(STORYBOOK_CHANNEL.replace('http', 'ws'))

  await new Promise((resolve, reject) => {
    channel.addEventListener('open', resolve, { once: true })
    channel.addEventListener('error', reject, { once: true })
  })

  return channel
}

type ChannelEvent = { type?: string; args?: unknown[] }

const parseEvent = (data: unknown) => JSON.parse(String(data)) as ChannelEvent

/** The story id of a `storyRendered` event on Storybook's channel, if it is one. */
function renderedStoryId(event: ChannelEvent): string | undefined {
  const [story] = event.type === 'storyRendered' ? (event.args ?? []) : []

  if (typeof story === 'string') return story
  if (story && typeof story === 'object' && 'storyId' in story) return String(story.storyId)
}

/**
 * Shows a story over Storybook's channel and resolves once the device has rendered it.
 * Storybook's own `select-story-sync` endpoint gives up after a second, less than the app
 * takes to open a story. The story already on screen does not render again when selected:
 * `remount` mounts it afresh, for the first story (which may be it) and for each state.
 */
function selectStory(
  channel: WebSocket,
  id: string,
  { remount, timeoutMs }: { remount: boolean; timeoutMs: number },
) {
  const events = remount ? ['setCurrentStory', 'forceRemount'] : ['setCurrentStory']
  let sent = 0

  return new Promise<void>((resolve, reject) => {
    const send = () => {
      const type = events[sent % events.length]

      sent += 1
      channel.send(JSON.stringify({ type, args: [{ viewMode: 'story', storyId: id }] }))
    }
    const onMessage = (message: MessageEvent) => {
      if (renderedStoryId(parseEvent(message.data)) !== id) return

      cleanup()
      resolve()
    }
    const resend = setInterval(send, STORY_SELECT_RESEND_MS)
    const timeout = setTimeout(() => {
      cleanup()
      reject(new Error(`Story ${id} did not render within ${timeoutMs / 1000} s`))
    }, timeoutMs)
    const cleanup = () => {
      clearInterval(resend)
      clearTimeout(timeout)
      channel.removeEventListener('message', onMessage)
    }

    channel.addEventListener('message', onMessage)
    send()
  })
}

/**
 * Notes another story rendering while a capture runs, such as one a second run selects on
 * the same channel: the screen it leaves is not the capture's story.
 */
function watchStory(channel: WebSocket, id: string) {
  let intruder: string | undefined
  const onMessage = (message: MessageEvent) => {
    const rendered = renderedStoryId(parseEvent(message.data))

    if (rendered !== undefined && rendered !== id) intruder ??= rendered
  }

  channel.addEventListener('message', onMessage)

  return {
    check() {
      if (intruder) throw new Error(`Story ${intruder} rendered during the capture of ${id}`)
    },
    stop() {
      channel.removeEventListener('message', onMessage)
    },
  }
}

async function screenshot(simulator: Simulator, file: string) {
  await $`xcrun simctl io ${simulator.udid} screenshot ${file}`.quiet()
}

/** A screenshot's pixels below the status bar band, as raw RGB(A). */
async function readPixels(file: string) {
  const image = sharp(file)
  const { width, height } = await image.metadata()
  const top = Math.ceil((height * STATUS_BAR_BAND_PERCENT) / 100)
  const { data, info } = await image
    .extract({ left: 0, top, width, height: height - top })
    .raw()
    .toBuffer({ resolveWithObject: true })

  return { data, channels: info.channels, count: info.width * info.height }
}

type Pixels = Awaited<ReturnType<typeof readPixels>>

/** The share of pixels, in percent, that differ between two screenshots below the status bar. */
function comparePixels(a: Pixels, b: Pixels) {
  if (a.data.length !== b.data.length) return 100

  let changed = 0

  for (let i = 0; i < a.data.length; i += a.channels) {
    if (
      Math.abs(a.data[i] - b.data[i]) > PIXEL_TOLERANCE ||
      Math.abs(a.data[i + 1] - b.data[i + 1]) > PIXEL_TOLERANCE ||
      Math.abs(a.data[i + 2] - b.data[i + 2]) > PIXEL_TOLERANCE
    ) {
      changed += 1
    }
  }

  return (changed / a.count) * 100
}

const isSameScreen = async (baseline: string, current: string) => {
  const [a, b] = await Promise.all([readPixels(baseline), readPixels(current)])

  return comparePixels(a, b) < MOVED_MISMATCH_PERCENT
}

/** Whether a screenshot has nothing drawn below the status bar. */
function isBlank({ data, channels, count }: Pixels) {
  for (let channel = 0; channel < Math.min(channels, 3); channel += 1) {
    let sum = 0
    let squares = 0

    for (let i = channel; i < data.length; i += channels) {
      sum += data[i]
      squares += data[i] * data[i]
    }

    const mean = sum / count

    if (Math.sqrt(squares / count - mean * mean) >= BLANK_STDEV) return false
  }

  return true
}

/**
 * Screenshots the screen into `file` once it is drawn: not blank, and the same as the
 * screenshot before it. A fixed wait either wastes time or catches the screen half drawn.
 */
async function screenshotWhenDrawn(simulator: Simulator, file: string) {
  const deadline = Date.now() + DRAW_TIMEOUT_MS

  await screenshot(simulator, file)

  let previous = await readPixels(file)

  for (;;) {
    await sleep(DRAW_POLL_MS)
    await screenshot(simulator, file)

    const current = await readPixels(file)
    const blank = isBlank(current)

    if (!blank && comparePixels(previous, current) < MOVED_MISMATCH_PERCENT) return
    if (Date.now() > deadline) {
      throw new Error(
        blank
          ? `The screen stayed blank for ${DRAW_TIMEOUT_MS / 1000} s`
          : `The screen was still changing after ${DRAW_TIMEOUT_MS / 1000} s`,
      )
    }

    previous = current
  }
}

/** Screenshots the story on screen, then scrolls and screenshots until its end. */
async function captureStory(simulator: Simulator, dir: string) {
  const frames: string[] = []
  const frame = (n: number) => path.join(dir, `${String(n).padStart(2, '0')}.png`)

  await sleep(settleMs)
  await screenshotWhenDrawn(simulator, frame(1))
  frames.push(frame(1))

  while (frames.length < maxFrames) {
    // agent-device does not see whether a scroll moved the page: the screenshots tell.
    await agentDevice(['scroll', 'down', '0.8'])
    await sleep(SCROLL_INDICATOR_FADE_MS)

    const next = frame(frames.length + 1)

    await screenshot(simulator, next)

    if (await isSameScreen(frames[frames.length - 1], next)) {
      await fs.rm(next)
      break
    }

    frames.push(next)
  }

  return frames
}

async function runStep(step: CaptureStep) {
  if ('press' in step) {
    await agentDevice(['press', step.press, ...(step.settle ? ['--settle'] : [])])
  } else if ('tapText' in step) {
    await agentDevice(['find', 'text', step.tapText, 'click'])
  } else if ('waitFor' in step) {
    await agentDevice(['wait', `text="${step.waitFor}"`, '5000'])
  } else {
    await agentDevice(['fill', step.fill, step.text])
  }
}

/**
 * Takes the story on screen through a state's steps and screenshots the state. A transient
 * one is caught in screenshots taken back to back around its last step: the one that
 * differs most from both the screen before that step and the screen at rest after it.
 */
async function captureState(simulator: Simulator, state: CaptureState, dir: string) {
  const file = path.join(dir, '01.png')

  // The steps act on the story once it is drawn; the screenshot is replaced below.
  await sleep(settleMs)
  await screenshotWhenDrawn(simulator, file)

  if (!state.transient) {
    for (const step of state.steps) await runStep(step)

    await sleep(settleMs)
    await screenshotWhenDrawn(simulator, file)

    return [file]
  }

  const steps = state.steps.slice(0, -1)
  const lastStep = state.steps[state.steps.length - 1]
  const shots: string[] = []
  const rest = path.join(dir, 'rest.png')
  const shoot = async () => {
    const shot = path.join(dir, `burst-${shots.length}.png`)

    shots.push(shot)
    await screenshot(simulator, shot)
  }

  try {
    for (const step of steps) await runStep(step)

    // The screen before the last step, then the burst while it runs and after it.
    await shoot()

    let stopAt = Number.POSITIVE_INFINITY
    let stepError: unknown
    const lastStepDone = runStep(lastStep)
      .catch((error: unknown) => {
        stepError = error ?? new Error(`State ${state.name}: its last step failed`)
      })
      .finally(() => {
        stopAt = Date.now() + TRANSIENT_WINDOW_MS
      })

    while (Date.now() < stopAt) await shoot()
    await lastStepDone
    if (stepError !== undefined) throw stepError

    await screenshotWhenDrawn(simulator, rest)

    const [before, ...burst] = shots
    const [beforePixels, restPixels] = await Promise.all([readPixels(before), readPixels(rest)])
    let shown: string | undefined
    let shownScore = TRANSIENT_MIN_PERCENT

    for (const shot of burst) {
      const pixels = await readPixels(shot)
      const score = Math.min(comparePixels(beforePixels, pixels), comparePixels(restPixels, pixels))

      if (score >= shownScore) {
        shown = shot
        shownScore = score
      }
    }

    if (!shown) {
      throw new Error(`State ${state.name} did not show: no screenshot after its last step had it`)
    }

    await fs.rename(shown, file)

    return [file]
  } finally {
    await Promise.all([...shots, rest].map(shot => fs.rm(shot, { force: true })))
  }
}

/** The manifest of an earlier run into the same directory, if there is one. */
async function readManifest(): Promise<Manifest | undefined> {
  const file = Bun.file(manifestPath)

  return (await file.exists()) ? ((await file.json()) as Manifest) : undefined
}

async function main() {
  const simulator = await findSimulator()
  const captures = planCaptures(await listStories())
  const earlier = await readManifest()

  console.log(`${captures.length} captures on ${simulator.name}, into ${outDir}`)

  await fs.mkdir(outDir, { recursive: true })

  if (options.appearance) {
    await $`xcrun simctl ui ${simulator.udid} appearance ${options.appearance}`.quiet()
  }

  await $`xcrun simctl status_bar ${simulator.udid} override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100`.quiet()

  const captured: CapturedStory[] = []
  const channel = await connectToChannel()

  try {
    await agentDevice([
      'open',
      Env.BUNDLE_ID,
      DEV_CLIENT_URL,
      '--relaunch',
      '--no-snapshot',
      '--platform',
      'ios',
      '--udid',
      simulator.udid,
    ])

    for (const [i, capture] of captures.entries()) {
      const { story, state } = capture
      const dir = path.join(outDir, capture.id)
      const entry: CapturedStory = {
        id: capture.id,
        storyId: story.id,
        state: state?.name,
        title: story.title,
        name: state ? `${story.name}: ${state.name}` : story.name,
        importPath: story.importPath,
        frames: [],
      }

      let attempt = 0

      while (attempt < CAPTURE_ATTEMPTS) {
        attempt += 1
        entry.error = undefined

        // What an earlier run or attempt left here would pass for this one's screenshots.
        await fs.rm(dir, { recursive: true, force: true })
        await fs.mkdir(dir, { recursive: true })

        try {
          await selectStory(channel, story.id, {
            remount: i === 0 || attempt > 1 || state !== undefined,
            timeoutMs: i === 0 ? FIRST_STORY_RENDER_TIMEOUT_MS : STORY_RENDER_TIMEOUT_MS,
          })

          const watch = watchStory(channel, story.id)

          try {
            const frames = state
              ? await captureState(simulator, state, dir)
              : await captureStory(simulator, dir)

            watch.check()
            entry.frames = frames.map(file => path.relative(outDir, file))
          } finally {
            watch.stop()
          }

          break
        } catch (error) {
          entry.error = error instanceof Error ? error.message : String(error)
          await fs.rm(dir, { recursive: true, force: true })

          if (attempt < CAPTURE_ATTEMPTS) {
            console.log(`[${i + 1}/${captures.length}] ${capture.id}: ${entry.error}; again`)
          }
        }
      }

      captured.push(entry)
      console.log(
        `[${i + 1}/${captures.length}] ${capture.id}: ${entry.error ?? `${entry.frames.length} frame(s)`}`,
      )
    }
  } finally {
    channel.close()
    await agentDevice(['close']).catch(() => {})
    await $`xcrun simctl status_bar ${simulator.udid} clear`.quiet().nothrow()

    const recaptured = new Set(captured.map(story => story.id))
    const manifest: Manifest = {
      generatedAt: new Date().toISOString(),
      simulator,
      stories: [
        ...(earlier?.stories ?? []).filter(story => !recaptured.has(story.id)),
        ...captured,
      ],
    }

    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2))
  }

  const failed = captured.filter(story => story.error)

  console.log(`Done: ${captured.length - failed.length} captured, ${failed.length} failed.`)
}

await main()
