# Expo Router Patterns

Concrete patterns for the two-tree layout described in `SKILL.md`. Examples use
a `projects` branch; adapt the names, keep the boundaries.

## Contents

- Route file shapes
- Groups and route identity
- Layout shapes
- Guards
- Index routes and landing redirects
- Typed params
- Typed navigation
- Dynamic and catch-all segments
- Not-found
- Shared-element transitions
- Deep links
- Static redirects
- Routed tests

## Route File Shapes

A leaf route file re-exports its page and nothing else:

```tsx
// src/app/(app)/profile.tsx
export { default } from '@/app-screens/app/screens/Profile'
```

```tsx
// src/app-screens/app/screens/Profile/index.tsx
export default function ProfilePage() {
  // the real screen lives here, with its private components alongside
}
```

The re-export is the whole file. Adding imports, wrappers, or conditional
rendering to a route file moves page logic into the URL tree, which is the one
thing this structure exists to prevent.

## Groups And Route Identity

Parenthesised directories organize files without contributing a URL segment:

```text
src/app/(app)/index.tsx           →  /
src/app/(app)/profile.tsx         →  /profile
src/app/auth/(intro)/index.tsx    →  /auth
src/app/(local-auth)/lockscreen.tsx → /lockscreen
```

Use a group when siblings share a layout or a guard but should not share a path
prefix — an authenticated shell, an onboarding flow, a locked state. Use a real
directory when the segment is part of the resource contract.

Because groups are invisible in the URL, a visible path does not uniquely
identify a file. Two different groups can own the same path in different
navigation states. Read params through the route contract rather than
reconstructing an id from the path.

## Layout Shapes

A layout renders a navigator and shared chrome. It never enumerates child paths
for registration — the filesystem does that:

```tsx
// src/app/auth/_layout.tsx
import { Stack } from 'expo-router'

export default function AuthLayout() {
  return <Stack screenOptions={{ title: '' }} />
}
```

`<Stack.Screen name="...">` is for per-screen *options*, not registration:

```tsx
<Stack>
  <Stack.Screen name="sign-up" options={{ presentation: 'modal' }} />
</Stack>
```

Use `<Slot />` when a branch needs shared chrome but no navigator of its own —
it renders the matched child directly, with no animation or header.

## Guards

Put the guard on the nearest layout whose whole subtree shares the rule.

`Stack.Protected` keeps the screen registered but unreachable while the guard is
false, so navigation state stays coherent:

```tsx
// src/app/(app)/_layout.tsx
<Stack>
  <Stack.Protected guard={isAuthenticated}>
    <Stack.Screen name="settings" />
  </Stack.Protected>
</Stack>
```

Use `<Redirect>` when the decision is a plain branch evaluated during render:

```tsx
// src/app/(app)/_layout.tsx
export default function AppLayout() {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) return <SplashPlaceholder />
  if (!isAuthenticated) return <Redirect href='/auth' />

  return <Stack />
}
```

Return the redirect before rendering the navigator. Rendering a navigator and
then redirecting from inside a child mounts the protected subtree first.

## Index Routes And Landing Redirects

A layout branch whose own screen has no content needs an explicit `index.tsx`.
Choose the destination from business rules, never from file order:

```tsx
// src/app/(app)/projects/[projectId]/index.tsx
export { default } from '@/app-screens/app/screens/Projects/screens/Item/Landing'
```

```tsx
// src/app-screens/app/screens/Projects/screens/Item/Landing/index.tsx
export default function ProjectLandingPage() {
  const { projectId } = useLocalSearchParams<'/projects/[projectId]'>()
  const canOpenWorkspace = useCanOpenWorkspace(projectId)

  return (
    <Redirect
      href={{
        pathname: canOpenWorkspace
          ? '/projects/[projectId]/workspace'
          : '/projects/[projectId]/overview',
        params: { projectId },
      }}
    />
  )
}
```

The forwarder is a page like any other, so it lives in `src/app-screens/` and the
route file stays a re-export.

## Typed Params

`typedRoutes` is enabled, so params can be typed by route path:

```tsx
const { projectId } = useLocalSearchParams<'/projects/[projectId]'>()
```

Prefer `useLocalSearchParams`: it resolves against the focused route and does
not re-render when an unrelated screen's params change. Reach for
`useGlobalSearchParams` only for route-agnostic work such as analytics, knowing
it fires while the screen is unfocused — in a stack, that means a background
screen observes the foreground screen's params.

Params are always `string | string[]`. Coerce deliberately, and validate values
arriving from deep links as untrusted input:

```tsx
const { page } = useLocalSearchParams<'/projects'>()
const pageNumber = Number.parseInt(String(page ?? '1'), 10) || 1
```

## Typed Navigation

Build destinations as objects, not concatenated strings, so the path and its
params stay checked:

```tsx
<Link href={{ pathname: '/projects/[projectId]', params: { projectId } }}>
  Open
</Link>

router.push({ pathname: '/projects/[projectId]', params: { projectId } })
```

Use `Link` for anything the user taps, and the imperative `router` for event
outcomes: submission success, sign-out, guard resolution. `router.replace` when
the current entry should not stay in history; `router.dismissTo` to unwind a
stack to a known screen.

## Dynamic And Catch-All Segments

```text
src/app/projects/[projectId].tsx      → /projects/:projectId
src/app/files/[...path].tsx           → /files/*        (path is string[])
src/app/(a,b)/shared.tsx              → registered under both groups
```

Keep identity in the path segment and everything else in query params. A
catch-all is for genuinely open-ended structures such as file paths; it is not a
substitute for modelling the resource.

## Shared-Element Transitions

`react-native-screen-transitions` ships an Expo Router navigator, so a branch
opts in by swapping `Stack` for `BlankStack` in its layout:

```tsx
// src/app/(app)/effects/_layout.tsx
import { BlankStack } from 'react-native-screen-transitions/expo-router'

// The bound tag is the resource id itself — the route already carries identity.
const getEffectId = (params: unknown): string | undefined => {
  'worklet'
  return (params as { effectId?: string } | undefined)?.effectId
}

<BlankStack>
  <BlankStack.Screen name='index' />
  <BlankStack.Screen
    name='[effectId]'
    options={{
      gestureEnabled: true,
      gestureDirection: ['vertical', 'horizontal'],
      transitionSpec: { open: OPEN_SPRING, close: Transition.Specs.FlingSpec },
      screenStyleInterpolator: ({ active, bounds }) => {
        'worklet'
        const id = getEffectId(active.route.params)
        if (!id) return {}
        return bounds({ id }).navigation.zoom()
      },
    }}
  />
</BlankStack>
```

`zoom()` only builds the layer map — the pace comes from `transitionSpec`.
Without one it falls back to a near-instant default that reads as a glitch.

Both ends of the animation declare the same id:

```tsx
// source, in the list
<Transition.Boundary id={effect.id} onPress={() => router.push({ … })}>

// destination
<Transition.Boundary id={effect.id} style={{ flex: 1 }}>
```

Two consequences to plan for. The interpolator runs as a worklet, so anything it
reads must be worklet-safe — hence the `'worklet'` directive on the param
reader. And both screens are mounted for the duration of the flight, so any
provider either of them owns exists twice; hoist shared ones to the layout.

## Not-Found

`src/app/+not-found.tsx` catches unmatched paths. It is a framework hook rather
than a product page, so implementing it in place is fine. Give it a way back —
a link to a real route — rather than only a message.

## Deep Links

`src/app/+native-intent.tsx` is the transport boundary. Map foreign URL shapes
onto existing route contracts here, and keep the rest of the app unaware that a
link arrived from outside:

```tsx
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    // rewrite third-party or legacy URL shapes onto real routes
    return path
  } catch {
    return '/'
  }
}
```

Throwing here can crash the app on launch — wrap the body and return a safe
fallback. Do not build a second navigation tree inside this file.

## Static Redirects

Permanent URL moves belong in the config plugin, not in a component that mounts
only after the tree renders:

```ts
// app.config.ts
plugins: [
  ['expo-router', {
    redirects: [{ source: '/old-profile', destination: '/profile', permanent: true }],
  }],
]
```

## Routed Tests

Params resolve against the active match, groups included, so a harness must
reproduce the real parent chain:

```tsx
import { renderRouter, screen } from 'expo-router/testing-library'

renderRouter(
  {
    '(app)/_layout': () => <Stack />,
    '(app)/projects/[projectId]': ProjectPage,
  },
  { initialUrl: '/projects/42' },
)

expect(screen).toHavePathname('/projects/42')
```

Reproduce the group directories. Do not weaken production typing or add fallback
params to make a test render.
