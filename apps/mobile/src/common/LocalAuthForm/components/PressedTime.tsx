import { View } from 'react-native'
import Svg, {
  Defs,
  FeComposite,
  FeFlood,
  FeGaussianBlur,
  FeMerge,
  FeMergeNode,
  FeOffset,
  Filter,
  G,
  Text,
} from 'react-native-svg'
import { useUniwind } from 'uniwind'

// Blind-debossed into the page and lit from the top-left (The Deboss Rule), as
// shallow as the bolt's press: inside each figure the upper-left wall falls
// into shadow and the lower-right wall catches the light. The floor sits a
// shade below the page: on paper the shadow carries the figures, on black card
// a narrow lit lower-right wall does, so they read as cut into it, not raised.
const PRESS = {
  paper: {
    floor: 'rgba(0, 0, 0, 0.03)',
    shadow: { color: 'rgba(0, 0, 0, 0.36)', dx: 1.6, dy: 2.4, blur: 1.6 },
    light: { color: 'rgba(255, 255, 255, 0.9)', dx: -0.8, dy: -1.2, blur: 0.9 },
  },
  card: {
    floor: 'rgba(0, 0, 0, 0.4)',
    shadow: { color: 'rgba(0, 0, 0, 0.9)', dx: 1.6, dy: 2.4, blur: 1.6 },
    light: { color: 'rgba(255, 255, 255, 0.24)', dx: -1.2, dy: -1.8, blur: 0.8 },
  },
}

const FONT_SIZE = 80
const HEIGHT = 84
const BASELINE = 68
// Fixed cells, so the figures hold still as the seconds tick (tabular figures).
const DIGIT_CELL = FONT_SIZE * 0.62
const SEPARATOR_CELL = FONT_SIZE * 0.34

/** Each character (ASCII digits and a colon) centred in its own cell. */
function layOutGlyphs(time: string) {
  const glyphs: { char: string; x: number }[] = []
  let width = 0

  for (const char of time.split('')) {
    const cell = char === ':' ? SEPARATOR_CELL : DIGIT_CELL
    glyphs.push({ char, x: width + cell / 2 })
    width += cell
  }

  return { glyphs, width }
}

type Props = {
  /** The time left, as `m:ss`. */
  time: string
  className?: string
}

/** A countdown pressed into the page in large figures. */
export function PressedTime({ time, className }: Props) {
  const { theme } = useUniwind()
  const { floor, shadow, light } = theme === 'dark' ? PRESS.card : PRESS.paper

  const { glyphs, width } = layOutGlyphs(time)

  return (
    <View accessible accessibilityRole='timer' accessibilityLabel={time} className={className}>
      <Svg width={width} height={HEIGHT}>
        <Defs>
          <Filter id='press' x='-10%' y='-20%' width='120%' height='140%'>
            <FeFlood floodColor={floor} result='floorFill' />
            <FeComposite in='floorFill' in2='SourceAlpha' operator='in' result='floor' />
            <FeFlood floodColor={shadow.color} result='shadowFill' />
            <FeComposite in='shadowFill' in2='SourceAlpha' operator='out' result='shadowAround' />
            <FeOffset in='shadowAround' dx={shadow.dx} dy={shadow.dy} result='shadowMoved' />
            <FeGaussianBlur in='shadowMoved' stdDeviation={shadow.blur} result='shadowSoft' />
            <FeComposite in='shadowSoft' in2='SourceAlpha' operator='in' result='shadow' />
            <FeFlood floodColor={light.color} result='lightFill' />
            <FeComposite in='lightFill' in2='SourceAlpha' operator='out' result='lightAround' />
            <FeOffset in='lightAround' dx={light.dx} dy={light.dy} result='lightMoved' />
            <FeGaussianBlur in='lightMoved' stdDeviation={light.blur} result='lightSoft' />
            <FeComposite in='lightSoft' in2='SourceAlpha' operator='in' result='light' />
            <FeMerge>
              <FeMergeNode in='floor' />
              <FeMergeNode in='shadow' />
              <FeMergeNode in='light' />
            </FeMerge>
          </Filter>
        </Defs>
        <G filter='url(#press)'>
          {glyphs.map(({ char, x }, index) => (
            <Text
              key={index}
              x={x}
              y={BASELINE}
              textAnchor='middle'
              fontFamily='Geist-SemiBold'
              fontSize={FONT_SIZE}
              fill='black'
            >
              {char}
            </Text>
          ))}
        </G>
      </Svg>
    </View>
  )
}
