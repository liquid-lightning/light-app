import type { MapScreen } from '../map-data'
import { assetUrl } from './asset-url'
import { pageName } from './page-name'

/** Every story of a screen with all of its screenshots, top to bottom of the page. */
export function ScreenPanel({ screen, onClose }: { screen: MapScreen; onClose: () => void }) {
  return (
    <aside className='absolute inset-y-0 right-0 z-10 flex w-[min(760px,100%)] flex-col border-l border-white/10 bg-neutral-950/95 text-neutral-100 backdrop-blur'>
      <header className='flex items-start gap-3 border-b border-white/10 p-4'>
        <div className='min-w-0 flex-1'>
          <p className='truncate font-mono text-sm text-sky-300'>{screen.url}</p>
          <p className='truncate text-xs text-neutral-400'>{pageName(screen)}</p>
        </div>
        <button
          type='button'
          className='rounded-md px-3 py-1 text-sm hover:bg-white/10'
          onClick={onClose}
        >
          Close
        </button>
      </header>

      <div className='flex flex-1 flex-wrap content-start gap-x-6 gap-y-8 overflow-y-auto p-4'>
        {(() => {
          if (!screen.stories.length) {
            return (
              <p className='text-sm text-neutral-400'>
                This screen has no story, so no screenshots.
              </p>
            )
          }

          return screen.stories.map(story => (
            <section key={story.id} className='max-w-full'>
              <h3 className='mb-2 text-sm font-medium'>{story.name}</h3>
              <div className='flex gap-3 overflow-x-auto'>
                {story.frames.map((frame, i) => (
                  <a
                    key={frame.full}
                    href={assetUrl(frame.full)}
                    target='_blank'
                    rel='noreferrer'
                    className='shrink-0'
                  >
                    <img
                      src={assetUrl(frame.thumb)}
                      alt={`${story.name}, screenshot ${i + 1}`}
                      loading='lazy'
                      decoding='async'
                      className='w-52 rounded-lg border border-white/10'
                    />
                  </a>
                ))}
              </div>
            </section>
          ))
        })()}
      </div>
    </aside>
  )
}
