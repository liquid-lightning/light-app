import { FileWarningIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import type { ViewProps } from 'react-native'
import { View } from 'react-native'

import { cn } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

type Props = {
  error: Error
} & ViewProps

// The failure is recorded where initialization owns it; this boundary only
// renders the fallback, so `error` must not reach the underlying View.
export default function AppInitializationErrorFallback({
  error: _error,
  className,
  ...rest
}: Props) {
  const { t } = useTranslation()

  return (
    <View
      {...rest}
      className={cn('bg-background flex flex-1 items-center justify-center', className)}
    >
      <UiLucideIcon as={FileWarningIcon} className='text-danger' />

      <UiText variant='headline-small' className='mt-4 text-center'>
        {t('Something went wrong.')}
      </UiText>
      <UiText variant='body-medium' className='text-muted mt-4 text-center'>
        {t('Please try again later.')}
      </UiText>
    </View>
  )
}
