import { useMemo } from 'react'
import { Skia, useGpu } from 'react-native-skia'
import { importDevice } from 'react-native-webgpu'
import tgpu, { type TgpuRoot } from 'typegpu'

import { logger } from '@/core/logging'

type ImportedDevice = {
  /** Skia's promise for the loss of the device this was imported from. */
  lost: Promise<unknown>
  device: GPUDevice
  root?: TgpuRoot
}

let imported: ImportedDevice | undefined
let dedicatedDevice: Promise<GPUDevice> | undefined

function getImportedDevice(): ImportedDevice {
  // Skia hands out one `lost` promise per device, so a new promise means Skia
  // replaced a lost device and everything made on the old one draws nothing.
  const { lost } = Skia.gpu
  if (imported?.lost !== lost) {
    imported = { lost, device: importDevice(Skia.getNativeDevice()) }
  }
  return imported
}

/**
 * The device Skia's Graphite backend renders with, wrapped as a regular
 * WebGPU `GPUDevice`.
 *
 * GPU work that exchanges textures with Skia must run on it: a three.js scene
 * drawn inside a Skia view, or a Skia drawing sampled by a three.js material.
 * A texture created on any other device can never be drawn by Skia. The
 * TypeGPU scenes render on it too ({@link useGpuDevice}).
 *
 * Sharing has a cost: every call on this device takes its lock, which Skia's
 * render threads and every Skia view's present on the main thread take as
 * well. GPU work that never touches Skia belongs on
 * {@link requestDedicatedGpuDevice}.
 *
 * Skia owns the device, so it is never destroyed here. When the GPU loses it
 * (a driver reset, out of memory, work refused in the background on iOS),
 * Skia makes a new one; the next call imports that one. Whatever holds the old
 * device must be made again: components get the new one from
 * {@link useGpuDevice}.
 */
export function getGpuDevice(): GPUDevice {
  return getImportedDevice().device
}

/**
 * {@link getGpuDevice} as React state: a new device after Skia replaced a lost
 * one, so effects keyed on it start over on the new device.
 */
export function useGpuDevice(): GPUDevice {
  const gpu = useGpu()
  // `gpu` changes exactly when Skia replaced its device.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => getGpuDevice(), [gpu])
}

/**
 * A TypeGPU root on {@link getGpuDevice}, for GPU work on the JS thread, such
 * as writing textures a scene samples.
 *
 * Built with `initFromDevice`, so it does not own the device. Replaced along
 * with the device after a loss; resources made on the old root are gone.
 */
export function getGpuRoot(): TgpuRoot {
  const current = getImportedDevice()
  current.root ??= tgpu.initFromDevice({ device: current.device })
  return current.root
}

/**
 * A GPU device of its own, isolated from Skia's — for GPU work that never
 * shares a texture with Skia, such as a three.js scene presenting straight to a
 * WebGPU `<Canvas>`.
 *
 * It has its own queue and its own lock, so a heavy scene on it neither waits
 * for Skia nor makes Skia wait. The price is that a texture created on it can
 * never be drawn by Skia, nor can Skia draw into one.
 *
 * Requested on the main JS runtime — the only runtime that delivers
 * `device.lost` — and shared by every caller. A lost device is dropped, so the
 * next call requests a fresh one.
 */
export function requestDedicatedGpuDevice(): Promise<GPUDevice> {
  dedicatedDevice ??= requestDevice().catch((error: unknown) => {
    dedicatedDevice = undefined
    throw error
  })
  return dedicatedDevice
}

async function requestDevice(): Promise<GPUDevice> {
  const adapter = await navigator.gpu.requestAdapter()
  if (!adapter) throw new Error('No WebGPU adapter available')

  const requested = await adapter.requestDevice()
  void requested.lost.then(info => {
    logger.warn('Dedicated GPU device lost', { reason: info.reason, message: info.message })
    dedicatedDevice = undefined
  })
  return requested
}
