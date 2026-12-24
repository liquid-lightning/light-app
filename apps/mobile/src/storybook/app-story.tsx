import type { StoryObj } from '@storybook/react-native'
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ExpoRoot, type Href } from 'expo-router'
import { ctx } from 'expo-router/_ctx'
import { resolveHref } from 'expo-router/build/link/href'
import { type ComponentProps, createContext, type ReactNode, use, useEffect, useState } from 'react'
import type { StoreApi } from 'zustand'

import { AppToasts } from '@/app-screens/components/AppToasts'
import { RootNavigationTheme } from '@/app-screens/components/RootNavigationTheme'
import { RootProviders } from '@/app-screens/components/RootProviders'
import { RootStack, type RootStackAccess } from '@/app-screens/components/RootStack'
import { assetChoicesStore } from '@/store/modules/asset-choices'
import { avatarStyleStore } from '@/store/modules/avatar-style'
import { displayUnitStore } from '@/store/modules/display-unit'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { localAuthStore } from '@/store/modules/local-auth'
import { walletConnectStore } from '@/store/modules/walletconnect'

import { cameraDouble } from './doubles/react-native-vision-camera'
import { showConfirmation } from './fixtures/confirmation'
import { createStoryQueryClient, type StoryCacheSeed } from './query-cache'

const StoryQueryClientContext = createContext<QueryClient | null>(null)
const StoryOverlayContext = createContext<ReactNode>(null)

// Every branch is open: a story is the page its URL names. Which branch the app allows comes
// from the wallet core's session, which a story has none of.
const EVERY_BRANCH: RootStackAccess = {
  onboarding: true,
  localAuth: true,
  app: true,
  connectDapp: true,
  dappRequest: true,
}

/**
 * The app's root layout in a story: its providers, navigation theme and navigator, with the
 * story's query cache in place of the app's.
 */
function StoryRootLayout() {
  const client = use(StoryQueryClientContext)
  const overlay = use(StoryOverlayContext)

  if (!client) throw new Error('A story renders the app inside its query client')

  return (
    <RootProviders>
      <QueryClientProvider client={client}>
        <RootNavigationTheme>
          <RootStack access={EVERY_BRANCH} />
          {overlay}
          <AppToasts />
        </RootNavigationTheme>
      </QueryClientProvider>
    </RootProviders>
  )
}

type RouteContext = ComponentProps<typeof ExpoRoot>['context']

const ROOT_LAYOUT = './_layout.tsx'

// The app's routes (`src/app`), every layout and page as they are, but the root layout.
const storyRoutes: RouteContext = Object.assign(
  (id: string) => (id === ROOT_LAYOUT ? { default: StoryRootLayout } : ctx(id)),
  { keys: () => ctx.keys(), resolve: (id: string) => ctx.resolve(id), id: ctx.id },
)

function resetStore<T>(store: StoreApi<T>) {
  store.setState(store.getInitialState(), true)
}

/**
 * Puts the device state the app keeps in its stores back to a fresh install's, before each
 * story: in Storybook their storage is in memory (see `doubles/`).
 */
export function resetDeviceState() {
  resetStore(localAuthStore.useLocalAuthStore)
  resetStore(hiddenAmountsStore.useStore)
  resetStore(displayUnitStore.useStore)
  resetStore(avatarStyleStore.useStore)
  resetStore(walletConnectStore.useStore)
  resetStore(assetChoicesStore.useStore)
  resetStore(cameraDouble.useStore)
  showConfirmation(null)
}

function StoryApp({
  route,
  cache,
  overlay,
}: {
  route: Href
  cache?: StoryCacheSeed
  overlay?: ReactNode
}) {
  const [client] = useState(() => createStoryQueryClient(cache))
  const [isMounting, setIsMounting] = useState(false)

  // The story before leaves the screen first: with both in one commit, the native navigators of
  // the new one now and then stay empty.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setIsMounting(true))

    return () => cancelAnimationFrame(frame)
  }, [])

  if (!isMounting) return null

  return (
    <StoryQueryClientContext value={client}>
      <StoryOverlayContext value={overlay}>
        <ExpoRoot context={storyRoutes} location={resolveHref(route)} />
      </StoryOverlayContext>
    </StoryQueryClientContext>
  )
}

// Storybook starts a story's render (a selection, a remount) with its `beforeEach`, and calls
// its `render` on every redraw. React Native Storybook remounts nothing by itself, so the app
// gets a fresh mount per started render: a remount then leaves nothing of what the story
// showed, its device state reset with it.
let startedRenders = 0

/**
 * A story of a page: the app opened at `route`, every layout, header and tab of it as on the
 * device, its queries reading what `cache` put in the story's query cache (nothing reaches the
 * wallet core) and its stores holding what `device` set (local auth, settings). An `overlay`
 * (a dialog the page opens) renders over the page, inside the app's providers.
 */
export function appStory({
  route,
  cache,
  device,
  overlay,
}: {
  route: Href
  cache?: StoryCacheSeed
  device?: () => void
  overlay?: ReactNode
}): StoryObj {
  return {
    beforeEach: () => {
      startedRenders += 1
      device?.()
    },
    render: (_args, { id }) => (
      <StoryApp key={`${id}#${startedRenders}`} route={route} cache={cache} overlay={overlay} />
    ),
  }
}
