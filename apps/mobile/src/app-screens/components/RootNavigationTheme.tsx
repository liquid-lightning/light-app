import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router/react-navigation'
import type { PropsWithChildren } from 'react'
import { useCSSVariable, useUniwind } from 'uniwind'

/**
 * The navigation theme of every navigator in the app, from the app theme's colors. Native
 * headers and bars take their light/dark style from the theme's `dark` flag, so it follows the
 * app theme rather than the default.
 */
export function RootNavigationTheme({ children }: PropsWithChildren) {
  const { theme } = useUniwind()
  const navigationTheme = theme === 'dark' ? DarkTheme : DefaultTheme
  const background = useCSSVariable('--background')
  const foreground = useCSSVariable('--foreground')
  const surface = useCSSVariable('--surface')
  const accent = useCSSVariable('--accent')
  const border = useCSSVariable('--border')

  return (
    <ThemeProvider
      value={{
        ...navigationTheme,
        colors: {
          ...navigationTheme.colors,
          primary: String(accent),
          background: String(background),
          text: String(foreground),
          card: String(surface),
          border: String(border),
        },
      }}
    >
      {children}
    </ThemeProvider>
  )
}
