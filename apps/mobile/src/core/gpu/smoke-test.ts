import type { TgpuMutable } from 'typegpu'
import * as d from 'typegpu/data'

import { getGpuRoot } from '@/core/gpu/device'
import { logger } from '@/core/logging'

const log = logger.child({ module: 'gpu-smoke-test' })

const THREAD_COUNT = 64
const Output = d.arrayOf(d.f32, THREAD_COUNT)

export type GpuSmokeTestResult = {
  ok: boolean
  detail: string
}

/**
 * Runs one compute pass on the GPU and verifies the result on the CPU.
 *
 * This exercises the whole toolchain end to end: the `unplugin-typegpu` Babel
 * plugin compiling the `'use gpu'` body to WGSL, the device shared with Skia,
 * and the buffer round trip. If the Babel plugin is missing, the shader body
 * stays plain JavaScript and this fails rather than silently doing nothing.
 */
export async function runGpuSmokeTest(): Promise<GpuSmokeTestResult> {
  let output: TgpuMutable<typeof Output> | undefined

  try {
    const root = getGpuRoot()
    output = root.createMutable(Output)
    const target = output

    const pipeline = root.createGuardedComputePipeline((index: number) => {
      'use gpu'
      target.$[index] = d.f32(index) * 2
    })

    pipeline.dispatchThreads(THREAD_COUNT)

    const values = await target.buffer.read()
    const mismatch = values.findIndex((value, index) => value !== index * 2)

    if (mismatch !== -1) {
      return {
        ok: false,
        detail: `Thread ${mismatch} returned ${values[mismatch]}, expected ${mismatch * 2}.`,
      }
    }

    return { ok: true, detail: `${THREAD_COUNT} threads returned the expected values.` }
  } catch (error) {
    log.error('GPU smoke test failed', error, { threadCount: THREAD_COUNT })

    return {
      ok: false,
      detail: error instanceof Error ? error.message : 'Unknown GPU failure.',
    }
  } finally {
    // The root is shared and outlives this check; only the buffer is ours.
    output?.buffer.destroy()
  }
}
