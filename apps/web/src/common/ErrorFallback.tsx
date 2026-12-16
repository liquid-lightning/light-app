import { useTranslate } from '@/localization/utils'
import { UiButton } from '@/ui/UiButton/base'
import {
  UiEmpty,
  UiEmptyContent,
  UiEmptyDescription,
  UiEmptyHeader,
  UiEmptyTitle,
} from '@/ui/UiEmpty/base'

/** Recovery screen for render failures caught by the app or route boundaries. */
export function ErrorFallback({ error, onReset }: { error: unknown; onReset: () => void }) {
  const { translate } = useTranslate()

  return (
    <UiEmpty className='size-full'>
      <UiEmptyHeader>
        <UiEmptyTitle>{translate('Something went wrong')}</UiEmptyTitle>
        <UiEmptyDescription>
          {translate('An unexpected error occurred. Please try again.')}
        </UiEmptyDescription>
      </UiEmptyHeader>
      <UiEmptyContent>
        {import.meta.env.DEV && error instanceof Error && (
          <pre className='bg-muted w-full overflow-auto rounded-lg p-3 text-left text-xs whitespace-pre-wrap'>
            {error.message}
          </pre>
        )}
        <UiButton onClick={onReset}>{translate('Try again')}</UiButton>
      </UiEmptyContent>
    </UiEmpty>
  )
}
