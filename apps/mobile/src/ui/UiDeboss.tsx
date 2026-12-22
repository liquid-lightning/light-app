import { View, type ViewProps } from 'react-native'
import { useUniwind } from 'uniwind'

import { cn } from '@/theme/utils'

type Depth = 'shallow' | 'medium' | 'deep'

// Lit from the top-left: the upper-left wall falls into shadow and the lower-right edge catches
// the light. A deeper press casts a longer shadow; at night a soft lit edge carries it, since a
// shadow cannot show on black.
const WALLS = {
  light: {
    shallow:
      'inset 1px 1.5px 2px rgba(0, 0, 0, 0.2), inset -0.5px -1px 1px rgba(255, 255, 255, 0.95)',
    medium:
      'inset 2px 3px 3px rgba(0, 0, 0, 0.26), inset -1px -1.5px 1px rgba(255, 255, 255, 0.95)',
    deep: 'inset 3px 5px 6px rgba(0, 0, 0, 0.22), inset -1.5px -2px 1.5px rgba(255, 255, 255, 0.95)',
    sunk: 'inset 4px 7px 10px rgba(0, 0, 0, 0.3), inset -1.5px -2px 1.5px rgba(255, 255, 255, 0.95)',
  },
  dark: {
    shallow:
      'inset 1px 1.5px 2px rgba(0, 0, 0, 0.9), inset -0.5px -1px 1px rgba(255, 255, 255, 0.12)',
    medium: 'inset 2px 3px 3px rgba(0, 0, 0, 0.9), inset -1px -1.5px 3px rgba(255, 255, 255, 0.18)',
    deep: 'inset 3px 5px 6px rgba(0, 0, 0, 0.9), inset -1.5px -2px 4px rgba(255, 255, 255, 0.18)',
    sunk: 'inset 4px 7px 10px rgba(0, 0, 0, 1), inset -1.5px -2px 4px rgba(255, 255, 255, 0.14)',
  },
}

// A press sinks a step deeper.
const PRESSED: Record<Depth, keyof (typeof WALLS)['light']> = {
  shallow: 'medium',
  medium: 'deep',
  deep: 'sunk',
}

// The floor sits a shade off what it is pressed into, so the press stays closed on any surface.
// At night the page is black, so its floor is a faint sheen; a raised surface's floor darkens.
const FLOOR = {
  light: { page: 'rgba(0, 0, 0, 0.035)', raised: 'rgba(0, 0, 0, 0.05)' },
  dark: { page: 'rgba(255, 255, 255, 0.015)', raised: 'rgba(0, 0, 0, 0.3)' },
}

type Props = ViewProps & {
  /** How far the shape is pressed in; deeper for a larger shape. */
  depth: Depth
  /** What it is pressed into: the page, or a raised surface such as a card or a sheet. */
  on?: keyof (typeof FLOOR)['light']
  /** Sinks the press a step deeper, as a key held down. */
  isPressed?: boolean
}

/**
 * A round or pill shape blind-debossed into its surface (The Deboss Rule): a floor a shade off
 * the surface, walls in shadow and light. Its children lie on the floor, under the walls. The
 * caller sizes it.
 */
export function UiDeboss({
  depth,
  on = 'page',
  isPressed = false,
  className,
  style,
  children,
  ...rest
}: Props) {
  const { theme } = useUniwind()
  const tone = theme === 'dark' ? 'dark' : 'light'

  return (
    <View
      {...rest}
      className={cn('rounded-full', className)}
      style={[{ backgroundColor: FLOOR[tone][on] }, style]}
    >
      {children}
      <View
        pointerEvents='none'
        className='absolute inset-0 rounded-full'
        style={{ boxShadow: WALLS[tone][isPressed ? PRESSED[depth] : depth] }}
      />
    </View>
  )
}
