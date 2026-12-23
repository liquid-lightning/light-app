import { dlopen, FFIType } from 'bun:ffi'
/**
 * The simulator's screen for a screenshot run (`capture-stories.ts`): reads it, waits until it
 * is drawn, and writes it as PNG. It is read from the framebuffer the simulator shares
 * (`capture-framebuffer.m`), or with `simctl` where that cannot be read.
 */
import fs from 'node:fs/promises'
import path from 'node:path'

import { $ } from 'bun'
import sharp from 'sharp'

// The status bar and the Dynamic Island, which the simulator shows and hides on its own: no
// comparison looks at them.
const STATUS_BAR_BAND = 0.07
// Comparisons look at every third pixel each way: enough for a line of small text.
const SAMPLE_STEP = 3
// A pixel whose channels each move by no more than this (0–255) has not changed: below it is
// the GPU scenes' dither.
const PIXEL_TOLERANCE = 16
// Below this share of changed pixels, in percent, two screens are the same one: a spinner, a
// ticking timer or a fading scroll indicator changes less.
const SAME_PERCENT = 1
// The screen is at rest once nothing on it changes for the quiet time, or, where something
// small keeps moving (a spinner), once nothing else does for this longer one.
const AT_REST_PERCENT = 0.05
const RESTLESS_QUIET_MS = 800
// Below the status bar, a screen this even (standard deviation of each channel, 0–255) has
// nothing drawn on it; a corner glyph the simulator draws stays under it.
const BLANK_STDEV = 1
const SETTLE_TIMEOUT_MS = 10_000
// A screen blank for this long is not going to be drawn.
const BLANK_TIMEOUT_MS = 2_000
// How long a change is waited for before the screen counts as one it does not show on.
const CHANGE_TIMEOUT_MS = 1500
// A recording keeps a frame this often at most: each takes megabytes.
const RECORD_INTERVAL_MS = 40
// A recorded frame shows a passing state when it differs by at least this share of pixels, in
// percent, from both the screen before it and the screen at rest after it.
const PASSING_MIN_PERCENT = 0.2

/** RGB pixels, row by row. */
type Pixels = { data: Uint8Array; width: number; height: number }

type Source = {
  name: string
  /** The shortest wait between two reads worth making. */
  intervalMs: number
  /** Changes whenever something is drawn; null when the source cannot tell. */
  version: () => number | null
  /** The screen, or every `step`th pixel of it below `top` (a share of its height). */
  read: (step?: number, top?: number) => Promise<Pixels>
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** The share of pixels, in percent, that differ between two reads of the screen. */
function difference(a: Pixels, b: Pixels) {
  if (a.data.length !== b.data.length) return 100

  let changed = 0

  for (let i = 0; i < a.data.length; i += 3) {
    if (
      Math.abs(a.data[i] - b.data[i]) > PIXEL_TOLERANCE ||
      Math.abs(a.data[i + 1] - b.data[i + 1]) > PIXEL_TOLERANCE ||
      Math.abs(a.data[i + 2] - b.data[i + 2]) > PIXEL_TOLERANCE
    ) {
      changed += 1
    }
  }

  return (changed / (a.data.length / 3)) * 100
}

function isBlank({ data }: Pixels) {
  const count = data.length / 3

  for (let channel = 0; channel < 3; channel += 1) {
    let sum = 0
    let squares = 0

    for (let i = channel; i < data.length; i += 3) {
      sum += data[i]
      squares += data[i] * data[i]
    }

    const mean = sum / count

    if (Math.sqrt(squares / count - mean * mean) >= BLANK_STDEV) return false
  }

  return true
}

/** The simulator's framebuffer; null when this Xcode does not let it be read. */
async function framebufferSource(udid: string, buildDir: string): Promise<Source | null> {
  const code = path.join(import.meta.dir, 'capture-framebuffer.m')
  const library = path.join(
    buildDir,
    `capture-framebuffer-${Bun.hash(await Bun.file(code).text()).toString(36)}.dylib`,
  )

  if (!(await Bun.file(library).exists())) {
    await fs.mkdir(buildDir, { recursive: true })

    const built =
      await $`xcrun clang -O2 -fobjc-arc -dynamiclib -framework Foundation -framework IOSurface ${code} -o ${library}`
        .nothrow()
        .quiet()

    if (built.exitCode !== 0) return null
  }

  const { symbols } = dlopen(library, {
    framebuffer_open: { args: [FFIType.cstring, FFIType.cstring], returns: FFIType.bool },
    framebuffer_width: { args: [], returns: FFIType.u32 },
    framebuffer_height: { args: [], returns: FFIType.u32 },
    framebuffer_version: { args: [], returns: FFIType.f64 },
    framebuffer_read: {
      args: [FFIType.ptr, FFIType.u32, FFIType.u32, FFIType.u32],
      returns: FFIType.bool,
    },
  })
  const developerDir = (await $`xcode-select -p`.text()).trim()

  if (!symbols.framebuffer_open(Buffer.from(`${udid}\0`), Buffer.from(`${developerDir}\0`))) {
    return null
  }

  return {
    name: 'framebuffer',
    intervalMs: 16,
    version: () => symbols.framebuffer_version(),
    read: async (step = 1, top = 0) => {
      const screenHeight = symbols.framebuffer_height()
      const skipped = Math.ceil(screenHeight * top)
      const width = Math.floor(symbols.framebuffer_width() / step)
      const height = Math.floor((screenHeight - skipped) / step)
      const data = new Uint8Array(width * height * 3)

      if (!symbols.framebuffer_read(data, data.length, step, skipped)) {
        throw new Error("The simulator's framebuffer could not be read")
      }

      return { data, width, height }
    },
  }
}

/** The screen as `simctl` screenshots it: slow, but not dependent on Xcode's internals. */
function simctlSource(udid: string, buildDir: string): Source {
  const file = path.join(buildDir, `screen-${udid}.png`)

  return {
    name: 'simctl',
    intervalMs: 400,
    version: () => null,
    read: async (step = 1, top = 0) => {
      await $`xcrun simctl io ${udid} screenshot ${file}`.quiet()

      const { data, info } = await sharp(file)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })

      if (step === 1 && top === 0) return { data, width: info.width, height: info.height }

      const skipped = Math.ceil(info.height * top)
      const width = Math.floor(info.width / step)
      const height = Math.floor((info.height - skipped) / step)
      const sampled = new Uint8Array(width * height * 3)

      for (let y = 0, to = 0; y < height; y += 1) {
        let from = (skipped + y * step) * info.width * 3

        for (let x = 0; x < width; x += 1, from += 3 * step, to += 3) {
          sampled[to] = data[from]
          sampled[to + 1] = data[from + 1]
          sampled[to + 2] = data[from + 2]
        }
      }

      return { data: sampled, width, height }
    },
  }
}

const writePng = ({ data, width, height }: Pixels, file: string) =>
  sharp(data, { raw: { width, height, channels: 3 } })
    .png()
    .toFile(file)

export type Screen = Awaited<ReturnType<typeof openScreen>>

/** Opens the screen of a booted simulator. `buildDir` keeps the compiled reader between runs. */
export async function openScreen(udid: string, buildDir: string) {
  const simctl = simctlSource(udid, buildDir)

  await fs.mkdir(buildDir, { recursive: true })

  // The framebuffer is trusted once it shows what simctl does.
  const source = await (async () => {
    const framebuffer = await framebufferSource(udid, buildDir)

    if (framebuffer) {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const [expected, read] = [
          await simctl.read(SAMPLE_STEP, STATUS_BAR_BAND),
          await framebuffer.read(SAMPLE_STEP, STATUS_BAR_BAND),
        ]

        if (difference(expected, read) < SAME_PERCENT) return framebuffer
      }
    }

    console.warn("The simulator's framebuffer cannot be read here: using simctl, which is slower")

    return simctl
  })()

  const sample = () => source.read(SAMPLE_STEP, STATUS_BAR_BAND)

  /**
   * Waits until the screen is drawn: not blank, and at rest for `quietMs`. With `changedFrom`,
   * the wait starts once the screen is no longer that one. Resolves with the screen.
   */
  async function settle({ quietMs, changedFrom }: { quietMs: number; changedFrom?: Pixels }) {
    const startedAt = Date.now()
    let version = source.version()
    let current = await sample()
    let still = { pixels: current, since: Date.now() }
    let calm = still
    let hasChanged = changedFrom === undefined
    let drawnAt = startedAt

    for (;;) {
      const now = Date.now()

      if (!hasChanged && changedFrom) {
        hasChanged =
          difference(changedFrom, current) >= SAME_PERCENT || now - startedAt > CHANGE_TIMEOUT_MS
        if (hasChanged) still = calm = { pixels: current, since: now }
      }

      const isAtRest =
        now - still.since >= quietMs || now - calm.since >= Math.max(quietMs, RESTLESS_QUIET_MS)

      if (isAtRest && isBlank(current)) {
        if (now - drawnAt > BLANK_TIMEOUT_MS) {
          throw new Error(`The screen stayed blank for ${BLANK_TIMEOUT_MS / 1000} s`)
        }
      } else {
        if (hasChanged && isAtRest) return current

        drawnAt = now
      }

      if (now - startedAt > SETTLE_TIMEOUT_MS) {
        throw new Error(`The screen was still changing after ${SETTLE_TIMEOUT_MS / 1000} s`)
      }

      await sleep(source.intervalMs)

      const drawn = source.version()

      if (drawn !== null && drawn === version) continue

      version = drawn
      current = await sample()

      const readAt = Date.now()

      if (difference(still.pixels, current) >= AT_REST_PERCENT) {
        still = { pixels: current, since: readAt }
      }
      if (difference(calm.pixels, current) >= SAME_PERCENT) {
        calm = { pixels: current, since: readAt }
      }
    }
  }

  return {
    sample,
    settle,

    /** Writes the screen to `file`; resolves once it is read, with the writing still under way. */
    async save(file: string) {
      const pixels = await source.read()

      return { written: writePng(pixels, file) }
    },

    isSame: (a: Pixels, b: Pixels) => difference(a, b) < SAME_PERCENT,

    /**
     * Records the screen from now on. `pick` ends the recording, given the screen at rest after
     * it, and writes the frame that differs most from both that and the first one.
     */
    async record() {
      const before = await sample()
      const frames: { sampled: Pixels; full: Pixels }[] = []
      let isRecording = true
      const recording = (async () => {
        let version = source.version()

        while (isRecording) {
          await sleep(Math.max(source.intervalMs, RECORD_INTERVAL_MS))

          const drawn = source.version()

          if (drawn !== null && drawn === version) continue

          version = drawn

          const sampled = await sample()
          const last = frames.at(-1)?.sampled ?? before

          if (difference(last, sampled) >= AT_REST_PERCENT) {
            frames.push({ sampled, full: await source.read() })
          }
        }
      })()

      const stop = async () => {
        isRecording = false
        await recording
      }

      return {
        stop,
        async pick(after: Pixels, file: string) {
          await stop()

          let shown: Pixels | undefined
          let shownScore = PASSING_MIN_PERCENT

          for (const { sampled, full } of frames) {
            const score = Math.min(difference(before, sampled), difference(after, sampled))

            if (score >= shownScore) {
              shown = full
              shownScore = score
            }
          }

          if (!shown) return false

          await writePng(shown, file)

          return true
        },
      }
    },
  }
}
