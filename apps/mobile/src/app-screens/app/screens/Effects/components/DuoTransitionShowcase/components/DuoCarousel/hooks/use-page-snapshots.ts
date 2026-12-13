import { type NativeStackNavigationProp, useNavigation } from 'expo-router'
import {
  type ComponentRef,
  type RefCallback,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import type { LayoutChangeEvent, View } from 'react-native'

import { logger } from '@/core/logging'

import type { DuoSurfaceHandle } from '../components/DuoSurface'

const log = logger.child({ module: 'duo-carousel' })

type PageView = ComponentRef<typeof View>

/** How long a page must stay unchanged after `invalidate` before it is captured. */
const PAGE_SETTLE_MS = 300

/**
 * Keeps the surface stocked with a snapshot of every page.
 *
 * Pages are ordinary views; a turn cannot draw views, so each page is
 * snapshotted into the surface's texture when it is laid out, when a new
 * surface attaches, and shortly after the page reports that its look changed
 * (an image finished loading, a control was used). Snapshots are kept per
 * page, not per position in the carousel, so a capture stays valid however
 * far and fast the carousel travels: a turn between any two pages always
 * finds both, and nothing has to be retaken when the carousel stops.
 *
 * A page without a size yet is skipped — the native snapshot of a zero-sized
 * view fails — and its layout captures it. Captures run one at a time, and a
 * page already waiting for one is not queued twice. Each capture only writes
 * its page; when the queue drains, the surface finishes the batch once (its
 * mips cover every page). `ready` holds until the surface has every page.
 *
 * Nothing is captured until the screen has finished appearing. A snapshot
 * renders the page's views on the main thread, and nine of them, each with a
 * mip rebuild, stuttered the screen's opening transition.
 */
export function usePageSnapshots(count: number, onReadyChange?: (ready: boolean) => void) {
  const pageViews = useRef(new Map<number, PageView>())
  /** Pages whose view has a non-zero size. */
  const laidOut = useRef(new Set<number>())
  /** Pages waiting in the queue for a capture that has not started. */
  const queued = useRef(new Set<number>())
  const surface = useRef<DuoSurfaceHandle | null>(null)
  const [appeared] = useState(() => Promise.withResolvers<void>())
  // Captures queue up behind the screen's appearance.
  const captures = useRef(appeared.promise)
  const [ready, setReady] = useState(false)

  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>()
  useEffect(
    () =>
      navigation.addListener('transitionEnd', ({ data }) => {
        if (!data.closing) appeared.resolve()
      }),
    [navigation, appeared],
  )

  const refreshReady = useCallback(() => {
    const next = surface.current?.holdsEveryPage() ?? false
    setReady(next)
    onReadyChange?.(next)
  }, [onReadyChange])

  const capture = useCallback(
    (index: number) => {
      if (queued.current.has(index)) return
      queued.current.add(index)
      captures.current = captures.current
        .then(async () => {
          // Off the queue before the capture: a change during it queues
          // another one.
          queued.current.delete(index)
          const view = pageViews.current.get(index)
          if (!view || !laidOut.current.has(index)) return
          // Read when the capture starts: the surface may have been replaced
          // (a resize) or removed while earlier captures ran.
          await surface.current?.writePage(index, view)
        })
        .catch((error: unknown) => log.error('Page snapshot failed', error, { index }))
        .then(() => {
          if (queued.current.size === 0) surface.current?.commitPages()
          refreshReady()
        })
    },
    [refreshReady],
  )

  const pendingInvalidations = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  /**
   * A page's look changed. The capture waits until the page has been still
   * for a moment, so a switch thumb or a press highlight is captured where it
   * ends rather than mid-animation, and a burst of changes costs one capture.
   */
  const invalidate = useCallback(
    (index: number) => {
      clearTimeout(pendingInvalidations.current.get(index))
      pendingInvalidations.current.set(
        index,
        setTimeout(() => {
          pendingInvalidations.current.delete(index)
          capture(index)
        }, PAGE_SETTLE_MS),
      )
    },
    [capture],
  )

  const registerPage = useCallback(
    (index: number): RefCallback<PageView> =>
      view => {
        if (!view) return
        pageViews.current.set(index, view)
        return () => {
          if (pageViews.current.get(index) === view) pageViews.current.delete(index)
        }
      },
    [],
  )

  const layoutPage = useCallback(
    (index: number) =>
      ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
        if (layout.width > 0 && layout.height > 0) {
          laidOut.current.add(index)
          capture(index)
        } else {
          laidOut.current.delete(index)
        }
      },
    [capture],
  )

  /** A new surface starts empty: stock it with every page. */
  const attachSurface = useCallback<RefCallback<DuoSurfaceHandle>>(
    handle => {
      surface.current = handle
      refreshReady()
      if (handle) for (let index = 0; index < count; index++) capture(index)
      return () => {
        if (surface.current === handle) surface.current = null
      }
    },
    [capture, count, refreshReady],
  )

  return { ready, invalidate, registerPage, layoutPage, attachSurface }
}
