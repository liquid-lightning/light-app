import { Surface } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { cn } from '@/theme/utils'

type Props = {
  /** The passcode's digit count. */
  length: number
  /** How many digits are entered. */
  entered: number
  /** A wrong entry: every dot shows the error until the entry clears. */
  hasError?: boolean
}

/** A passcode entry's progress as dots, read out as the count of digits entered. */
export function PasscodeDots({ length, entered, hasError = false }: Props) {
  const { t } = useTranslation()

  return (
    <Surface
      accessible
      accessibilityLabel={t('{{entered}} of {{total}} digits entered', { entered, total: length })}
      className='flex-row gap-5 px-8 py-5'
    >
      {Array.from({ length }, (_, index) => {
        const isFilled = index < entered

        return (
          <View
            key={index}
            className={cn(
              'size-4 rounded-full border-2 transition-all',
              hasError && 'border-danger bg-danger',
              !hasError && isFilled && 'border-accent bg-accent',
              !hasError && !isFilled && 'border-muted bg-transparent',
              !hasError && index === entered - 1 && 'scale-110',
            )}
          />
        )
      })}
    </Surface>
  )
}
