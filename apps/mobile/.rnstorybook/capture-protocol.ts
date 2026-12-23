/**
 * What the app and the screenshot run (`scripts/capture-stories.ts`) tell each other over
 * Storybook's channel, beside Storybook's own events.
 */

/** App → run: a story is mounted and laid out. `storyRendered` comes before that. */
export const STORY_SHOWN = 'capture/storyShown'
/** Run → app: asks where the story's vertical scroll areas are; answered with `SCROLL_AREAS`. */
export const GET_SCROLL_AREAS = 'capture/getScrollAreas'
export const SCROLL_AREAS = 'capture/scrollAreas'
/** Run → app: draws the app in an appearance at once, where the system's own switch fades. */
export const SET_APPEARANCE = 'capture/setAppearance'

export type StoryShown = { storyId: string }

export type SetAppearance = { appearance: 'light' | 'dark' }

/** In points. */
export type ScrollArea = { offset: number; contentHeight: number; height: number }

export type ScrollAreas = { areas: ScrollArea[] }
