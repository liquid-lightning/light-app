import { Handle, type NodeProps, Position } from '@xyflow/react'

import type { ScreenFlowNode } from '../layout-map'
import { useScreenSelection } from '../screen-selection'
import { assetUrl } from './asset-url'
import { pageName } from './page-name'

/** A screen: its URL and page, the top screenshot of one of its stories, and a story switcher. */
export function ScreenNode({ data: { screen } }: NodeProps<ScreenFlowNode>) {
  const { openScreen, storyIndex, showStory } = useScreenSelection()
  const index = storyIndex(screen.id)
  const story = screen.stories.at(index)
  const count = screen.stories.length

  return (
    <div className='flex h-full w-full flex-col gap-2 rounded-2xl border border-white/10 bg-neutral-900 p-3 text-neutral-100 shadow-lg'>
      <Handle type='target' position={Position.Top} isConnectable={false} className='opacity-0' />

      <div className='min-w-0'>
        <p className='truncate font-mono text-xs text-sky-300' title={screen.url}>
          {screen.url}
        </p>
        <p className='truncate text-[11px] text-neutral-400' title={pageName(screen)}>
          {pageName(screen)}
        </p>
      </div>

      <button
        type='button'
        className='nodrag flex aspect-[1206/2622] w-full cursor-zoom-in items-center justify-center overflow-hidden rounded-xl bg-black'
        onClick={() => openScreen(screen)}
      >
        {(() => {
          const frame = story?.frames.at(0)

          if (!frame)
            return (
              <span className='px-4 text-center text-xs text-neutral-500'>
                No story for this screen
              </span>
            )

          return (
            <img
              src={assetUrl(frame.thumb)}
              alt={`${screen.url}: ${story?.name}`}
              loading='lazy'
              decoding='async'
              className='h-full w-full'
            />
          )
        })()}
      </button>

      <div className='nodrag flex h-7 items-center gap-1 text-xs'>
        {count > 1 && (
          <button
            type='button'
            aria-label='Previous story'
            className='rounded-md px-2 py-1 text-neutral-300 hover:bg-white/10'
            onClick={() => showStory(screen.id, (index - 1 + count) % count)}
          >
            ‹
          </button>
        )}
        <span className='min-w-0 flex-1 truncate text-center text-neutral-300' title={story?.name}>
          {story?.name ?? '—'}
          {count > 1 && <span className='text-neutral-500'>{` · ${index + 1}/${count}`}</span>}
        </span>
        {count > 1 && (
          <button
            type='button'
            aria-label='Next story'
            className='rounded-md px-2 py-1 text-neutral-300 hover:bg-white/10'
            onClick={() => showStory(screen.id, (index + 1) % count)}
          >
            ›
          </button>
        )}
      </div>
    </div>
  )
}
