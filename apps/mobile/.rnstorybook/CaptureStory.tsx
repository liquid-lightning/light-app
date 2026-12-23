import { type ReactElement, useEffect, useRef } from 'react'
import {
  Appearance,
  type HostInstance,
  StatusBar,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native'
import { addons } from 'storybook/preview-api'

import {
  GET_SCROLL_AREAS,
  SCROLL_AREAS,
  type ScrollArea,
  type ScrollAreas,
  SET_APPEARANCE,
  type SetAppearance,
  STORY_SHOWN,
  type StoryShown,
} from './capture-protocol'

type TreeElement = NonNullable<HostInstance['firstElementChild']>

const isHost = (element: TreeElement): element is HostInstance => 'setNativeProps' in element

/**
 * The vertical scroll areas on screen under `element`. Their scroll indicators are hidden on the
 * way: one shows for a second after a scroll, and the run would wait for it to go.
 */
function scrollAreasIn(element: TreeElement, windowHeight: number): ScrollArea[] {
  const inside = [...element.children].map(child => {
    const areas = scrollAreasIn(child, windowHeight)

    if (child.tagName.includes('ScrollView') && child.clientHeight > 0) {
      const { top, bottom } = child.getBoundingClientRect()

      if (top < windowHeight && bottom > 0) {
        if (isHost(child)) child.setNativeProps({ showsVerticalScrollIndicator: false })
        areas.unshift({
          offset: child.scrollTop,
          // `scrollHeight` is never less than the area's own; the content comes beside a
          // refresh control.
          contentHeight: Math.max(0, ...[...child.children].map(each => each.clientHeight)),
          height: child.clientHeight,
        })
      }
    }

    return { tag: child.tagName, areas }
  })

  // Of a stack's screens the last one covers the others.
  if (element.tagName.endsWith('ScreenStack')) return inside.at(-1)?.areas ?? []

  // The tabs not selected are mounted too, in the same place. Theirs were never drawn, so the
  // system has not moved them clear of the header.
  const tabs = inside.filter(({ tag }) => tag.includes('TabsScreen'))
  const drawn = tabs.filter(({ areas }) => areas.some(({ offset }) => offset !== 0))
  const shown = drawn.length === 1 ? drawn : inside

  return shown.flatMap(({ areas }) => areas)
}

type Props = {
  /** A new object each time a story renders, the same story remounted too. */
  story?: { id: string }
  children: ReactElement
}

/**
 * A story in the screenshot run (`bun run storybook:capture`): alone on the screen, telling the
 * run when it is on it and whether there is more to scroll to.
 */
export function CaptureStory({ story, children }: Props) {
  const markerRef = useRef<HostInstance>(null)
  const { height } = useWindowDimensions()
  const colorScheme = useColorScheme()

  useEffect(() => {
    if (!story) return

    // The first frame is drawn with the story mounted; by the second it is on the screen.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        addons.getChannel().emit(STORY_SHOWN, { storyId: story.id } satisfies StoryShown)
      })
    })

    return () => cancelAnimationFrame(frame)
  }, [story])

  useEffect(() => {
    const channel = addons.getChannel()
    const answer = () => {
      const root = markerRef.current?.ownerDocument?.documentElement

      channel.emit(SCROLL_AREAS, {
        areas: root ? scrollAreasIn(root, height) : [],
      } satisfies ScrollAreas)
    }

    const setAppearance = ({ appearance }: SetAppearance) => Appearance.setColorScheme(appearance)

    channel.on(GET_SCROLL_AREAS, answer)
    channel.on(SET_APPEARANCE, setAppearance)

    return () => {
      channel.off(GET_SCROLL_AREAS, answer)
      channel.off(SET_APPEARANCE, setAppearance)
    }
  }, [height])

  return (
    <>
      {/* The system's own appearance, which colors the status bar, is not the one the run set. */}
      <StatusBar barStyle={colorScheme === 'dark' ? 'light-content' : 'dark-content'} />
      {children}
      {/* Takes no space: only a way into the tree of what is on screen. */}
      <View ref={markerRef} collapsable={false} style={{ position: 'absolute' }} />
    </>
  )
}
