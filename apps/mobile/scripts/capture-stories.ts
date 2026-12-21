/**
 * Screenshots every Storybook story on an iOS Simulator, scrolling each to its end.
 *
 * Start Storybook for the run (`bun run storybook:capture`), boot one iPhone simulator with
 * the dev client installed, then run `bun run storybook:screenshots`: it launches the dev
 * client on Storybook itself. Options:
 *   --simulator <name|udid>  the simulator, when more than one iPhone is booted
 *   --metro <url>            the Storybook Metro (default http://localhost:8081; Expo moves
 *                            it to the next port when 8081 is taken)
 *   --story <text>           only the stories whose id contains the text
 *   --max-frames <n>         screenshots per story at most (default 8)
 *   --settle-ms <ms>         wait after a story renders (default 1200)
 *   --out <dir>              output directory (default tmp/screens/<time> at the repo root)
 *
 * Each story gets `<out>/<story id>/01.png`, `02.png`, … (one per scroll), and
 * `<out>/manifest.json` lists them.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'

import { $ } from 'bun'

import { Env } from '../env'

const STORYBOOK_CHANNEL = 'http://localhost:7007'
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

type StoryIndexEntry = { type: string; id: string; title: string; name: string; importPath: string }

type Simulator = { name: string; udid: string }

type CapturedStory = {
  id: string
  title: string
  name: string
  importPath: string
  frames: string[]
  error?: string
}

const { values: options } = parseArgs({
  options: {
    simulator: { type: 'string' },
    metro: { type: 'string', default: 'http://localhost:8081' },
    story: { type: 'string' },
    'max-frames': { type: 'string', default: '8' },
    'settle-ms': { type: 'string', default: '1200' },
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
const settleMs = Number(options['settle-ms'])
const outDir = path.resolve(
  options.out ??
    path.join(REPO_ROOT, 'tmp/screens', new Date().toISOString().replace(/[:.]/g, '-')),
)
// agent-device refuses a state directory path with `..` in it.
const agentDeviceEnv = {
  ...process.env,
  AGENT_DEVICE_STATE_DIR: path.join(REPO_ROOT, 'tmp/agent-device-state'),
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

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

  return Object.values(index.entries).filter(
    entry => entry.type === 'story' && (!options.story || entry.id.includes(options.story)),
  )
}

async function connectToChannel(): Promise<WebSocket> {
  const channel = new WebSocket(STORYBOOK_CHANNEL.replace('http', 'ws'))

  await new Promise((resolve, reject) => {
    channel.addEventListener('open', resolve, { once: true })
    channel.addEventListener('error', reject, { once: true })
  })

  return channel
}

/** The story id of a `storyRendered` event on Storybook's channel, if it is one. */
function renderedStoryId(data: unknown): string | undefined {
  const event = JSON.parse(String(data)) as { type?: string; args?: unknown[] }
  const [story] = event.type === 'storyRendered' ? (event.args ?? []) : []

  if (typeof story === 'string') return story
  if (story && typeof story === 'object' && 'storyId' in story) return String(story.storyId)
}

/**
 * Shows a story over Storybook's channel and resolves once the device has rendered it.
 * Storybook's own `select-story-sync` endpoint gives up after a second, less than the app
 * takes to open a story. The story already on screen does not render again when selected,
 * so the first one, which may be it, is also remounted.
 */
function selectStory(channel: WebSocket, id: string, isFirst: boolean) {
  const events = isFirst ? ['setCurrentStory', 'forceRemount'] : ['setCurrentStory']
  let sent = 0

  return new Promise<void>((resolve, reject) => {
    const send = () => {
      const type = events[sent % events.length]

      sent += 1
      channel.send(JSON.stringify({ type, args: [{ viewMode: 'story', storyId: id }] }))
    }
    const onMessage = (message: MessageEvent) => {
      if (renderedStoryId(message.data) !== id) return

      cleanup()
      resolve()
    }
    const timeoutMs = isFirst ? FIRST_STORY_RENDER_TIMEOUT_MS : STORY_RENDER_TIMEOUT_MS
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

async function screenshot(simulator: Simulator, file: string) {
  await $`xcrun simctl io ${simulator.udid} screenshot ${file}`.quiet()
}

type ScreenshotDiff = {
  totalPixels: number
  regions?: { differentPixels: number; normalizedRect: { y: number; height: number } }[]
}

async function isSameScreen(baseline: string, current: string) {
  const diff = await agentDevice<ScreenshotDiff>([
    'diff',
    'screenshot',
    '--baseline',
    baseline,
    current,
  ])
  const changed = (diff.regions ?? [])
    .filter(
      region => region.normalizedRect.y + region.normalizedRect.height > STATUS_BAR_BAND_PERCENT,
    )
    .reduce((sum, region) => sum + region.differentPixels, 0)

  return (changed / diff.totalPixels) * 100 < MOVED_MISMATCH_PERCENT
}

/** Screenshots the story on screen, then scrolls and screenshots until its end. */
async function captureStory(simulator: Simulator, dir: string) {
  const frames: string[] = []
  const frame = (n: number) => path.join(dir, `${String(n).padStart(2, '0')}.png`)

  await fs.mkdir(dir, { recursive: true })
  await screenshot(simulator, frame(1))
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

  return frames.map(file => path.relative(outDir, file))
}

async function main() {
  const simulator = await findSimulator()
  const stories = await listStories()

  console.log(`${stories.length} stories on ${simulator.name}, into ${outDir}`)

  await fs.mkdir(outDir, { recursive: true })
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

    for (const [i, story] of stories.entries()) {
      const entry: CapturedStory = {
        id: story.id,
        title: story.title,
        name: story.name,
        importPath: story.importPath,
        frames: [],
      }

      try {
        await selectStory(channel, story.id, i === 0)
        await sleep(settleMs)
        entry.frames = await captureStory(simulator, path.join(outDir, story.id))
      } catch (error) {
        entry.error = error instanceof Error ? error.message : String(error)
      }

      captured.push(entry)
      console.log(
        `[${i + 1}/${stories.length}] ${story.id}: ${entry.error ?? `${entry.frames.length} frame(s)`}`,
      )
    }
  } finally {
    channel.close()
    await agentDevice(['close']).catch(() => {})
    await $`xcrun simctl status_bar ${simulator.udid} clear`.quiet().nothrow()
    await fs.writeFile(
      path.join(outDir, 'manifest.json'),
      JSON.stringify(
        { generatedAt: new Date().toISOString(), simulator, stories: captured },
        null,
        2,
      ),
    )
  }

  const failed = captured.filter(story => story.error)

  console.log(`Done: ${captured.length - failed.length} captured, ${failed.length} failed.`)
}

await main()
