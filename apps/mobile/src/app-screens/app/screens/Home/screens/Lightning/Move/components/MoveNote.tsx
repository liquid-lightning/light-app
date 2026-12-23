import type { Msat } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { type MsatDisplayAsset, useMsatFormat } from '@/common/lightning/use-msat-format'
import { UiText } from '@/ui/UiText'

type Props = {
  /** Where the money goes: "From your wallet to your node". */
  text: string
  steps: number
  /** What the network takes, about; null until there is an amount to go by. */
  fee: Msat | null
  feeAsset: MsatDisplayAsset
  /** What stays behind, or goes with it. */
  extra?: string
  /** Why the amount can't move, as the wallet or the node read it. */
  error?: string
}

/** What a move does, under its amount: from where to where, in how many steps, at what fee. */
export function MoveNote({ text, steps, fee, feeAsset, extra, error }: Props) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()

  return (
    <View className='gap-1'>
      <UiText variant='body-small' className='text-muted'>
        {[
          text,
          t('{{count}} step', { count: steps }),
          ...(fee === null
            ? []
            : [
                t('network fee about {{fee}}', { fee: format(fee, feeAsset, { hideable: false }) }),
              ]),
        ].join(' · ')}
      </UiText>
      {extra !== undefined && (
        <UiText variant='body-small' className='text-muted'>
          {extra}
        </UiText>
      )}
      {error !== undefined && (
        <UiText variant='body-small' className='text-danger'>
          {error}
        </UiText>
      )}
    </View>
  )
}
