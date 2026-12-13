import { type Ref, useEffect, useImperativeHandle, useMemo, useState } from 'react'
import { PixelRatio, StyleSheet } from 'react-native'
import { Canvas, type GPUDrawElementImageSourceView } from 'react-native-webgpu'
import { createSynchronizable, type Synchronizable } from 'react-native-worklets'

import { getGpuRoot } from '@/core/gpu/device'
import { useGpuScene } from '@/core/gpu/use-gpu-scene'

import { createSlotTexture, rebuildSlotMips, writeSlot } from './page-slots'
import type { DuoPages } from './scene'
import { duoScene, setPages } from './scene.worklet'

export type DuoSurfaceHandle = {
  /**
   * Snapshots `page` (a mounted view with a non-zero size) for every turn
   * that shows page `index`. Shows only after {@link commitPages}. Rejects
   * when the snapshot fails.
   */
  writePage: (index: number, page: GPUDrawElementImageSourceView) => Promise<void>
  /** Finishes the pages written so far and redraws: one call after a burst of writes. */
  commitPages: () => void
  /** Whether every page has a snapshot; a new surface holds none. */
  holdsEveryPage: () => boolean
}

type DuoSurfaceProps = {
  /** The page in points; the surface fills it and draws the lifted leaf past it. */
  pageSize: { width: number; height: number }
  pageCount: number
  radius: number
  /**
   * Carousel progress in pages, unbounded and looping over `pageCount`: the
   * integer part is the leaving page.
   */
  progress: Synchronizable<number>
  active?: boolean
  ref?: Ref<DuoSurfaceHandle>
}

/** Camera distance as a multiple of the page width: closer exaggerates the lift. */
const PERSPECTIVE_PER_WIDTH = 2.5
/** Room around the page for the lifted edge, as a share of the page side. */
const OVERFLOW_X = 0.03
const OVERFLOW_Y = 0.14
/** Photographs at rest must stay sharp, so the canvas and the snapshots run at up to 2×. */
const MAX_PIXEL_RATIO = 2

/**
 * The Duo turn over snapshots of the carousel's pages (see `scene.ts`).
 *
 * Pages are snapshotted on the JS thread, the only one that can read a view's
 * pixels, into a texture on Skia's device — the device the scene draws with —
 * and handed to the scene, which owns it from then on.
 */
export function DuoSurface({
  pageSize,
  pageCount,
  radius,
  progress,
  active,
  ref,
}: DuoSurfaceProps) {
  // Bumped by every snapshot written, so the scene redraws without the
  // progress moving.
  const [contentVersion] = useState(() => createSynchronizable(0))

  // The leaf is see-through past the page, and the page has rounded corners.
  const { canvas, scene } = useGpuScene(
    duoScene,
    { progress, contentVersion },
    { maxPixelRatio: MAX_PIXEL_RATIO, alphaMode: 'premultiplied', active },
  )

  const pixelRatio = Math.min(PixelRatio.get(), MAX_PIXEL_RATIO)
  const textureWidth = Math.max(1, Math.round(pageSize.width * pixelRatio))
  const textureHeight = Math.max(1, Math.round(pageSize.height * pixelRatio))
  // `getGpuRoot()` follows Skia's device, which `useGpuScene` restarts on.
  const root = getGpuRoot()
  const slots = useMemo(
    () => createSlotTexture(root, textureWidth, textureHeight, pageCount),
    [root, textureWidth, textureHeight, pageCount],
  )

  useImperativeHandle(ref, () => {
    const held = new Set<number>()
    return {
      writePage: async (index, page) => {
        await writeSlot(root, slots, index, page)
        held.add(index)
      },
      commitPages: () => {
        rebuildSlotMips(slots)
        contentVersion.setBlocking(version => version + 1)
      },
      holdsEveryPage: () => held.size === pageCount,
    }
  }, [root, slots, pageCount, contentVersion])

  const marginX = pageSize.width * OVERFLOW_X
  const marginY = pageSize.height * OVERFLOW_Y

  const pages = useMemo<DuoPages>(
    () => ({
      texture: slots.raw,
      pageCount,
      canvasSize: [pageSize.width + 2 * marginX, pageSize.height + 2 * marginY],
      pageOrigin: [marginX, marginY],
      pageSize: [pageSize.width, pageSize.height],
      radius,
      perspective: pageSize.width * PERSPECTIVE_PER_WIDTH,
      pointsPerPixel: 1 / pixelRatio,
      texelsPerPoint: textureWidth / pageSize.width,
    }),
    [slots, pageCount, pageSize, marginX, marginY, radius, pixelRatio, textureWidth],
  )

  // Also sent to every scene that starts, which is when `send` changes.
  // Kit types `send` as a method, but it is a closure that does not use `this`.
  // oxlint-disable-next-line typescript/unbound-method
  const send = scene?.send
  useEffect(() => {
    send?.(setPages, pages)
  }, [send, pages])

  return (
    <Canvas
      {...canvas}
      // Translucent by default (Android TextureView); iOS follows `alphaMode`.
      pointerEvents='none'
      style={[
        StyleSheet.absoluteFill,
        { top: -marginY, bottom: -marginY, left: -marginX, right: -marginX },
      ]}
    />
  )
}
