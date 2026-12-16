import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

type EmptyProps = {
  title: string
  description?: string
  className?: string
}

/** A region with nothing to show: a line, or a title with what to do about it. */
export default function UiEmptyNoData({ title, description, className }: EmptyProps) {
  return (
    <UiEmpty className={className}>
      <UiEmptyHeader>
        {(() => {
          if (description === undefined) return <UiEmptyDescription>{title}</UiEmptyDescription>

          return (
            <>
              <UiEmptyTitle>{title}</UiEmptyTitle>
              <UiEmptyDescription>{description}</UiEmptyDescription>
            </>
          )
        })()}
      </UiEmptyHeader>
    </UiEmpty>
  )
}
