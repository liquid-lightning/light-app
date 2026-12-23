import { useMemo } from 'react'
import { Canvas, DashPathEffect, Group, Path, Shadow, Skia, type SkPath } from 'react-native-skia'
import { useCSSVariable, useUniwind } from 'uniwind'

import type { LightningFigures } from '@/app-screens/app/screens/Home/hooks/use-lightning-state'

// The track is pressed into the page (The Deboss Rule), lit from the top-left; the fills lie in it.
const TRACK_WIDTH = 18
const FILL_WIDTH = 10
// Between two fills of a ring.
const FILL_GAP = 3

// The channel's ring, inside the money's: a shallower press with thinner fills.
const CHANNEL_RADIUS_SCALE = 0.8
const CHANNEL_TRACK_WIDTH = 12
const CHANNEL_FILL_WIDTH = 5
// Round dots: a near-zero dash with round caps, then the gap to the next.
const DOTS = [0.5, 9]
// The last known channel, unusable now.
const STALE_OPACITY = 0.3

// The wallet's fill is ink a step under full strength, so the arc does not outweigh the amount.
const WALLET_OPACITY = 0.8
// The node's share is Muted, held back between the wallet's ink and Lightning's accent.
const NODE_OPACITY = 0.55

const PRESS = {
  paper: {
    floor: 'rgba(0, 0, 0, 0.06)',
    shadow: 'rgba(0, 0, 0, 0.26)',
    light: 'rgba(255, 255, 255, 0.95)',
  },
  // On the black page the shadow side cannot show: the lit lower edge and a faint sheen on the
  // floor carry the press, the floor still no lighter than a shade off the page.
  card: {
    floor: 'rgba(255, 255, 255, 0.045)',
    shadow: 'rgba(0, 0, 0, 0.9)',
    light: 'rgba(255, 255, 255, 0.24)',
  },
}

const toDegrees = (radians: number) => (radians * 180) / Math.PI

/** The gauge's height for its width: the half ring and its track's lower edge. */
export const gaugeHeightOf = (width: number) => width / 2 + TRACK_WIDTH / 2

/**
 * How far in from each side the inside of the gauge's innermost track starts at its baseline:
 * what the amount written inside it keeps clear of.
 */
export const gaugeInsetOf = (width: number, hasChannel: boolean) => {
  const radius = (width - TRACK_WIDTH) / 2
  const innerTrack = hasChannel
    ? { radius: radius * CHANNEL_RADIUS_SCALE, width: CHANNEL_TRACK_WIDTH }
    : { radius, width: TRACK_WIDTH }

  return width / 2 - innerTrack.radius + innerTrack.width / 2
}

/** What the wallet, the node and the channels hold of the total. */
type GaugeShares = { wallet: number; node: number; lightning: number }

/** The asset's channel as the gauge's inner ring. */
export type GaugeChannel = {
  figures: LightningFigures
  /**
   * What the channel can send as a share of its capacity (what it can send and receive), 0 to
   * 1, the rest what it can receive. Null draws no split (amounts hidden or not read).
   */
  sendShare: number | null
}

type Props = {
  width: number
  /**
   * The total's parts, each 0 to 1; the wallet's whole when the asset has no Lightning part or
   * the split is hidden. Null draws the empty track (nothing read yet).
   */
  shares: GaugeShares | null
  /** The asset's channel, drawn inside the total's ring; none when Lightning is not shown. */
  channel?: GaugeChannel
}

/** A half ring's fill span in degrees, the fills' round caps kept inside the track's. */
type HalfRing = {
  arc: (start: number, sweep: number) => SkPath
  start: number
  span: number
  /** Between two fills, their round caps included. */
  gap: number
}

function halfRing(width: number, radius: number, trackWidth: number, fillWidth: number): HalfRing {
  const center = width / 2
  const oval = { x: center - radius, y: center - radius, width: radius * 2, height: radius * 2 }
  const arc = (start: number, sweep: number) =>
    Skia.PathBuilder.Make().addArc(oval, start, sweep).detach()
  const capInset = toDegrees(trackWidth / 2 / radius)
  const gap = toDegrees((fillWidth + FILL_GAP) / radius)

  return { arc, start: 180 + capInset, span: 180 - capInset * 2, gap }
}

/**
 * Fills splitting a half ring's span by their `shares`, in order from its start. A part too
 * small to draw as a round fill shows as none, its length left to the others.
 */
function fillsOf({ arc, start, span, gap }: HalfRing, shares: number[]): (SkPath | null)[] {
  const drawn = shares.map(share => (span * share > gap ? share : 0))
  const whole = drawn.reduce((sum, share) => sum + share, 0)
  const length = span - gap * (drawn.filter(share => share > 0).length - 1)
  let at = start

  return drawn.map(share => {
    if (share === 0) return null

    const sweep = (length * share) / whole
    const fill = arc(at, sweep)

    at += sweep + gap

    return fill
  })
}

/**
 * One asset's total as a half ring pressed into the page: the wallet's part in ink from the
 * left, the node's in Muted after it, Lightning's in the accent last. With a channel, a second
 * ring inside it is the channels' capacity: what is yours to pay solid in the accent, the room
 * to be paid dotted (not money). The caller writes the amount inside it.
 */
export function AssetGauge({ width, shares, channel }: Props) {
  const { theme } = useUniwind()
  const press = theme === 'dark' ? PRESS.card : PRESS.paper
  const ink = String(useCSSVariable('--foreground'))
  const muted = String(useCSSVariable('--muted'))
  const accent = String(useCSSVariable('--accent'))
  const warning = String(useCSSVariable('--warning'))
  const height = gaugeHeightOf(width)
  const figures = channel?.figures
  const sendShare = channel?.sendShare ?? null

  const { wallet, node, lightning } = shares ?? {}
  const outer = useMemo(() => {
    const ring = halfRing(width, (width - TRACK_WIDTH) / 2, TRACK_WIDTH, FILL_WIDTH)
    const track = ring.arc(180, 180)
    if (wallet === undefined || node === undefined || lightning === undefined) {
      return { track, wallet: null, node: null, lightning: null }
    }

    const [walletFill, nodeFill, lightningFill] = fillsOf(ring, [wallet, node, lightning])

    return { track, wallet: walletFill, node: nodeFill, lightning: lightningFill }
  }, [width, wallet, node, lightning])

  const inner = useMemo(() => {
    if (figures === undefined) return null

    const ring = halfRing(
      width,
      ((width - TRACK_WIDTH) / 2) * CHANNEL_RADIUS_SCALE,
      CHANNEL_TRACK_WIDTH,
      CHANNEL_FILL_WIDTH,
    )
    const track = ring.arc(180, 180)
    if (figures === 'empty' || sendShare === null) return { track, send: null, receive: null }

    const [send, receive] = fillsOf(ring, [sendShare, 1 - sendShare])

    // Committed, not spendable yet: only what it will send, in the waiting tone.
    return { track, send, receive: figures === 'pending' ? null : receive }
  }, [width, figures, sendShare])

  return (
    <Canvas style={{ width, height }} accessibilityElementsHidden importantForAccessibility='no'>
      <Path
        path={outer.track}
        style='stroke'
        strokeWidth={TRACK_WIDTH}
        strokeCap='round'
        color={press.floor}
      >
        <Shadow dx={1} dy={1.5} blur={2} color={press.shadow} inner />
        <Shadow dx={-0.5} dy={-1} blur={1} color={press.light} inner />
      </Path>
      {outer.wallet && (
        <Path
          path={outer.wallet}
          style='stroke'
          strokeWidth={FILL_WIDTH}
          strokeCap='round'
          color={ink}
          opacity={WALLET_OPACITY}
        />
      )}
      {outer.node && (
        <Path
          path={outer.node}
          style='stroke'
          strokeWidth={FILL_WIDTH}
          strokeCap='round'
          color={muted}
          opacity={NODE_OPACITY}
        />
      )}
      {outer.lightning && (
        <Path
          path={outer.lightning}
          style='stroke'
          strokeWidth={FILL_WIDTH}
          strokeCap='round'
          color={accent}
        />
      )}
      {inner && (
        <>
          {/* As deep a press as the outer track's, so the thinner ring still reads by day and at night. */}
          <Path
            path={inner.track}
            style='stroke'
            strokeWidth={CHANNEL_TRACK_WIDTH}
            strokeCap='round'
            color={press.floor}
          >
            <Shadow dx={1} dy={1.5} blur={2} color={press.shadow} inner />
            <Shadow dx={-0.5} dy={-1} blur={1} color={press.light} inner />
          </Path>
          <Group opacity={figures === 'stale' ? STALE_OPACITY : 1}>
            {inner.send && (
              <Path
                path={inner.send}
                style='stroke'
                strokeWidth={CHANNEL_FILL_WIDTH}
                strokeCap='round'
                color={figures === 'pending' ? warning : accent}
              >
                {figures === 'pending' && <DashPathEffect intervals={DOTS} />}
              </Path>
            )}
            {inner.receive && (
              <Path
                path={inner.receive}
                style='stroke'
                strokeWidth={CHANNEL_FILL_WIDTH}
                strokeCap='round'
                color={accent}
              >
                <DashPathEffect intervals={DOTS} />
              </Path>
            )}
          </Group>
        </>
      )}
    </Canvas>
  )
}
