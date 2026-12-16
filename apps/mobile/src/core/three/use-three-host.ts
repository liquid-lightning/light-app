import { useCallback, useEffect, useState } from 'react'
import { type LayoutChangeEvent, PixelRatio } from 'react-native'
import { createSynchronizable, scheduleOnRuntime } from 'react-native-worklets'

import { useVsyncAnimationFrames } from '@/core/gpu/frame-driver'
import { useRenderVisibility } from '@/core/gpu/use-render-visibility'
import { logger } from '@/core/logging'

import { getThreeRuntime } from './runtime'
import { startThreeScene, stopThreeScene, type ThreeSceneOutput } from './scene-host'
import type {
  PixelSize,
  ThreeHostOptions,
  ThreeRendererOptions,
  ThreeSceneFactory,
  ThreeSkiaScene,
} from './types'

/** What a scene renders into, resolved once its view is laid out. */
export type ThreeHostTarget = { device: GPUDevice; output: ThreeSceneOutput }

const DEFAULT_RENDERER: ThreeRendererOptions = { antialias: true }

/** A sharp-enough buffer without paying for a 3× one. */
const defaultPixelRatio = () => Math.min(PixelRatio.get(), 2)

let nextSceneId = 1

/**
 * The lifecycle every three.js view shares, whatever it renders into: layout,
 * visibility, the display-driven frame loop, and starting and stopping the
 * scene on the three.js runtime.
 *
 * `resolveTarget` runs once the view has a size, and again whenever the scene
 * restarts (a resize, a new factory, new options, a new `targetKey`). It
 * returns `null` when the view is not mounted yet. `targetKey` is compared by
 * identity, so a replaced device restarts the scene on the new one.
 */
export function useThreeHost(
  makeScene: ThreeSceneFactory<ThreeSkiaScene>,
  options: ThreeHostOptions,
  resolveTarget: () => ThreeHostTarget | Promise<ThreeHostTarget> | null,
  targetKey: unknown,
) {
  const runtime = getThreeRuntime()
  const [view, setView] = useState<PixelSize | null>(null)
  const [{ visibleFlag, invalidation }] = useState(() => ({
    visibleFlag: createSynchronizable(false),
    invalidation: createSynchronizable(0),
  }))

  const visible = useRenderVisibility(options.active)
  const pixelRatio = options.pixelRatio ?? defaultPixelRatio()
  const frameloop = options.frameloop ?? 'always'
  const precompile = options.precompile ?? false
  // Options usually arrive as inline literals; key the restart on their
  // content rather than their identity.
  const rendererKey = JSON.stringify(options.renderer ?? DEFAULT_RENDERER)

  useVsyncAnimationFrames(runtime, visible)

  // Mirrored into the three.js runtime, which reads it every frame.
  useEffect(() => {
    visibleFlag.setBlocking(visible)
  }, [visibleFlag, visible])

  const onLayout = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    const { width, height } = layout
    setView(previous =>
      previous?.width === width && previous.height === height ? previous : { width, height },
    )
  }, [])

  const invalidate = useCallback(() => {
    invalidation.setBlocking(count => count + 1)
  }, [invalidation])

  useEffect(() => {
    if (!view || view.width === 0 || view.height === 0) return

    let cancelled = false
    let sceneId: number | undefined

    Promise.resolve(resolveTarget())
      .then(target => {
        if (cancelled || !target) return
        sceneId = nextSceneId++
        scheduleOnRuntime(runtime, startThreeScene, {
          id: sceneId,
          device: target.device,
          output: target.output,
          view,
          pixelRatio,
          renderer: JSON.parse(rendererKey) as ThreeRendererOptions,
          frameloop,
          precompile,
          makeScene,
          visible: visibleFlag,
          invalidation,
        })
      })
      .catch((error: unknown) => logger.error('three.js scene target failed', { error }))

    // Tasks run on the runtime in order, so the stop always lands after the
    // start it pairs with.
    return () => {
      cancelled = true
      if (sceneId !== undefined) scheduleOnRuntime(runtime, stopThreeScene, sceneId)
    }
    // `resolveTarget` reads refs and is recreated every render; the scene
    // restarts on what it resolves from, which the other dependencies cover.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [
    runtime,
    view,
    makeScene,
    pixelRatio,
    rendererKey,
    frameloop,
    precompile,
    targetKey,
    visibleFlag,
    invalidation,
  ])

  return { onLayout, invalidate }
}
