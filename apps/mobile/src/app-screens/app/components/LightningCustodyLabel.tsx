import type { LightningCustody } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import { cn } from '@/theme/utils'
import { UiText } from '@/ui/UiText'

type Props = {
  custody: LightningCustody
  className?: string
}

/**
 * "Held by the service" wherever money the service holds shows (plan §7.0);
 * nothing for a node the user holds.
 */
export function LightningCustodyLabel({ custody, className }: Props) {
  const { t } = useTranslation()

  if (custody !== 'service') return null

  return (
    <UiText variant='body-small' className={cn('text-muted', className)}>
      {t('Held by the service')}
    </UiText>
  )
}
