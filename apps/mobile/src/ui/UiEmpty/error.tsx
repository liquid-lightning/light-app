import { Button } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

type FailedProps = {
  title: string
  /** Why, in the user's terms. */
  description?: string
  /** Reads it again; none when reading again cannot help. */
  onRetry?: () => void
  /** The retry's label: "Try again" unless the failure names its own ("Reconnect"). */
  retryLabel?: string
  isRetrying?: boolean
  className?: string
}

/** A region whose first read failed, with a retry. */
export default function UiEmptyError({
  title,
  description,
  onRetry,
  retryLabel,
  isRetrying = false,
  className,
}: FailedProps) {
  const { t } = useTranslation()

  return (
    <UiEmpty className={className}>
      <UiEmptyHeader>
        <UiEmptyTitle>{title}</UiEmptyTitle>
        {description !== undefined && <UiEmptyDescription>{description}</UiEmptyDescription>}
      </UiEmptyHeader>
      {onRetry && (
        <Button isDisabled={isRetrying} onPress={onRetry}>
          {retryLabel ?? t('Try again')}
        </Button>
      )}
    </UiEmpty>
  )
}
