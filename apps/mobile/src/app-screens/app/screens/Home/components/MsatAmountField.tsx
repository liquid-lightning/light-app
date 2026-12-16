import type { ComponentProps } from 'react'

import {
  type MsatDisplayAsset,
  useMsatFormat,
} from '@/app-screens/app/screens/Home/hooks/use-msat-format'

import { AmountField } from './AmountField'

type Props = Omit<ComponentProps<typeof AmountField>, 'unit' | 'hasDecimals'> & {
  /** The amount's asset, which sets its unit. */
  asset: MsatDisplayAsset
}

/** An amount typed in the user's Lightning display unit. */
export function MsatAmountField({ asset, ...rest }: Props) {
  const { unitLabel, inputDecimals } = useMsatFormat()

  return <AmountField {...rest} unit={unitLabel(asset)} hasDecimals={inputDecimals(asset) > 0} />
}
