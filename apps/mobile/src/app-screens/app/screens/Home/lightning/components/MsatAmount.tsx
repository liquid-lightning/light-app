import type { Msat } from '@repo/wallet-core'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { UiText } from '@/ui/UiText'

import { type MsatDisplayAsset, useMsatFormat } from '../hooks/use-msat-format'

type Props = Omit<ComponentProps<typeof UiText>, 'children'> & {
  msat: Msat | null
  asset: MsatDisplayAsset
  /** Keeps sub-sat precision, for fees. */
  full?: boolean
}

/** A Lightning amount with its unit, in the user's display unit; masked while amounts are hidden. */
export function MsatAmount({ msat, asset, full, ...rest }: Props) {
  const { t } = useTranslation()
  const { format, isHidden } = useMsatFormat()

  return (
    <UiText accessibilityLabel={isHidden ? t('Amount hidden') : undefined} {...rest}>
      {format(msat, asset, { full })}
    </UiText>
  )
}
