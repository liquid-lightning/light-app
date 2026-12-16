import type { SharedValue } from 'react-native-reanimated'
import { Pagination } from 'react-native-reanimated-carousel'
import { useCSSVariable } from 'uniwind'

const DOT_SIZE = 6

type Props = {
  count: number
  /** The carousel's own progress, so the dots move with its slides. */
  progress: SharedValue<number>
}

/** The assets carousel's page dots; nothing for a single slide. */
export function AssetsCarouselDots({ count, progress }: Props) {
  const accentColor = useCSSVariable('--accent')
  const mutedColor = useCSSVariable('--muted')

  if (count < 2) return null

  return (
    <Pagination
      count={count}
      progress={progress}
      containerStyle={{ gap: DOT_SIZE }}
      dotStyle={{
        width: DOT_SIZE,
        height: DOT_SIZE,
        borderRadius: DOT_SIZE / 2,
        backgroundColor: String(mutedColor),
      }}
      activeDotStyle={{ backgroundColor: String(accentColor) }}
    />
  )
}
