import { useMemo } from 'react'
import { Canvas, Path, Shadow, Skia } from 'react-native-skia'
import { useCSSVariable, useUniwind } from 'uniwind'

// The track is pressed into the page (The Deboss Rule), lit from the top-left; the fills lie in it.
const TRACK_WIDTH = 18
const FILL_WIDTH = 10
// Between the wallet's fill and Lightning's.
const FILL_GAP = 3

// The wallet's fill is ink a step under full strength, so the arc does not outweigh the amount.
const WALLET_OPACITY = 0.8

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

type Props = {
  width: number
  /**
   * The wallet's part of the total, 0 to 1, with Lightning holding the rest; 1 when the asset
   * has no Lightning part. Null draws the empty track (nothing read yet).
   */
  walletShare: number | null
}

/**
 * One asset's total as a half ring pressed into the page: the wallet's part in ink from the
 * left, Lightning's in the accent after it. The caller writes the amount inside it.
 */
export function AssetGauge({ width, walletShare }: Props) {
  const { theme } = useUniwind()
  const press = theme === 'dark' ? PRESS.card : PRESS.paper
  const ink = String(useCSSVariable('--foreground'))
  const accent = String(useCSSVariable('--accent'))
  const height = gaugeHeightOf(width)

  const { track, wallet, lightning } = useMemo(() => {
    const radius = (width - TRACK_WIDTH) / 2
    const oval = { x: TRACK_WIDTH / 2, y: TRACK_WIDTH / 2, width: radius * 2, height: radius * 2 }
    const arc = (start: number, sweep: number) =>
      Skia.PathBuilder.Make().addArc(oval, start, sweep).detach()
    // Round caps reach past an arc's ends; the fills stop inside the track's.
    const capInset = toDegrees(TRACK_WIDTH / 2 / radius)
    const gap = toDegrees((FILL_WIDTH + FILL_GAP) / radius)
    const span = 180 - capInset * 2
    const start = 180 + capInset

    if (walletShare === null) return { track: arc(180, 180), wallet: null, lightning: null }

    const walletSweep = span * walletShare
    // A part too small to draw as a round fill shows as none.
    const hasWallet = walletSweep > gap
    const hasLightning = span - walletSweep > gap

    return {
      track: arc(180, 180),
      wallet: hasWallet ? arc(start, hasLightning ? walletSweep - gap / 2 : span) : null,
      lightning: hasLightning
        ? arc(
            hasWallet ? start + walletSweep + gap / 2 : start,
            hasWallet ? span - walletSweep - gap / 2 : span,
          )
        : null,
    }
  }, [width, walletShare])

  return (
    <Canvas style={{ width, height }} accessibilityElementsHidden importantForAccessibility='no'>
      <Path
        path={track}
        style='stroke'
        strokeWidth={TRACK_WIDTH}
        strokeCap='round'
        color={press.floor}
      >
        <Shadow dx={1} dy={1.5} blur={2} color={press.shadow} inner />
        <Shadow dx={-0.5} dy={-1} blur={1} color={press.light} inner />
      </Path>
      {wallet && (
        <Path
          path={wallet}
          style='stroke'
          strokeWidth={FILL_WIDTH}
          strokeCap='round'
          color={ink}
          opacity={WALLET_OPACITY}
        />
      )}
      {lightning && (
        <Path
          path={lightning}
          style='stroke'
          strokeWidth={FILL_WIDTH}
          strokeCap='round'
          color={accent}
        />
      )}
    </Canvas>
  )
}
