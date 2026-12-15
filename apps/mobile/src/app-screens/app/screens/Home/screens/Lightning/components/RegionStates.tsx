import { Button, Spinner } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

/** A region still reading its first data. */
export function RegionLoading({ label }: { label: string }) {
  return (
    <View className='items-center py-10'>
      <Spinner size='lg' accessibilityLabel={label} />
    </View>
  )
}

type FailedProps = {
  title: string
  /** Why, in the user's terms. */
  description: string
  /** Reads it again; none when reading again cannot help (a record the node does not know). */
  onRetry?: () => void
  /** The retry's label: "Try again" unless the failure names its own ("Reconnect"). */
  retryLabel?: string
  isRetrying?: boolean
}

/** A region whose first read failed, with a retry. */
export function RegionFailed({
  title,
  description,
  onRetry,
  retryLabel,
  isRetrying = false,
}: FailedProps) {
  const { t } = useTranslation()

  return (
    <UiEmpty>
      <UiEmptyHeader>
        <UiEmptyTitle>{title}</UiEmptyTitle>
        <UiEmptyDescription>{description}</UiEmptyDescription>
      </UiEmptyHeader>
      {onRetry && (
        <Button isDisabled={isRetrying} onPress={onRetry}>
          {retryLabel ?? t('Try again')}
        </Button>
      )}
    </UiEmpty>
  )
}

/** A region with nothing to list: a line, or a title with what to do about it. */
export function RegionEmpty({ title, description }: { title: string; description?: string }) {
  return (
    <UiEmpty>
      <UiEmptyHeader>
        {description === undefined && <UiEmptyDescription>{title}</UiEmptyDescription>}
        {description !== undefined && (
          <>
            <UiEmptyTitle>{title}</UiEmptyTitle>
            <UiEmptyDescription>{description}</UiEmptyDescription>
          </>
        )}
      </UiEmptyHeader>
    </UiEmpty>
  )
}
