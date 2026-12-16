import { isLightningError } from '@repo/wallet-core'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

type Props = {
  /** Null while the record loads. */
  error: Error | null
  loadingLabel: string
  /** The record's page in skeleton parts, shown while it loads. */
  skeleton: ReactNode
  failedTitle: string
  /** Why the node has no such record (`not-found`, a hash from a link). */
  notFoundDescription: string
  onRetry: () => void
}

/** A payment's or an invoice's page while its record loads, or once reading it failed. */
export function RecordFallback({
  error,
  loadingLabel,
  skeleton,
  failedTitle,
  notFoundDescription,
  onRetry,
}: Props) {
  const { t } = useTranslation()
  const errorMessage = useLightningErrorMessage()

  return (
    <UiPage isKeyboardAware>
      {(() => {
        if (error === null) return <UiSkeleton label={loadingLabel}>{skeleton}</UiSkeleton>

        // A record the core is still writing (a just-settled pay) turns up on a later read.
        if (isLightningError(error, 'not-found')) {
          return (
            <UiEmptyError title={failedTitle} description={notFoundDescription} onRetry={onRetry} />
          )
        }

        return (
          <UiEmptyError
            title={failedTitle}
            description={errorMessage.ofError(error, t('Try again in a moment.'))}
            onRetry={onRetry}
          />
        )
      })()}
    </UiPage>
  )
}
