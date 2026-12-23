import { useRoute } from 'expo-router/react-navigation'

const decode = (value: string) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/**
 * A param of the screen this renders in, also from a stack's `screenLayout`: there
 * `useLocalSearchParams` reads the focused screen's, which another one replaces while this one
 * is still up. Undefined unless it is a single value; it comes from the URL, so it is not trusted.
 */
export function useScreenParam(name: string): string | undefined {
  const params: object = useRoute().params ?? {}
  const value: unknown = Reflect.get(params, name)

  return typeof value === 'string' ? decode(value) : undefined
}
