import type { Holding } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { splitOf } from '@/app-screens/app/screens/Home/asset-lightning'
import { displayAssetOf } from '@/app-screens/app/screens/Home/holdings'
import { useAssetActions } from '@/app-screens/app/screens/Home/hooks/use-asset-actions'
import { baseUnitsToMsat } from '@/common/lightning/msat-units'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import UiLinkButtonAccent from '@/ui/UiLinkButton/accent'
import { UiText } from '@/ui/UiText'

/**
 * What of the asset an address can't be paid with: in Lightning, or on the node, from where it can
 * move to the wallet. Nothing when the wallet holds all of it.
 */
export function ElsewhereNote({ holding }: { holding: Holding }) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const actionsOf = useAssetActions()
  const split = splitOf(holding)

  if (!split || (split.lightning === '0' && split.node === '0')) return null

  const amountOf = (amount: string) => format(baseUnitsToMsat(amount), displayAssetOf(holding))
  const lightning = amountOf(split.lightning)
  const node = amountOf(split.node)
  const withdraw = actionsOf(holding).find(({ id }) => id === 'withdraw')

  const text = (() => {
    if (split.node === '0') {
      return t('Your other {{amount}} are in Lightning.', { amount: lightning })
    }
    if (split.lightning === '0') {
      return t('Your other {{amount}} are on your node.', { amount: node })
    }

    return t('You also have {{lightning}} in Lightning and {{node}} on your node.', {
      lightning,
      node,
    })
  })()

  return (
    <View className='items-start gap-1'>
      <UiText variant='body-small' className='text-muted'>
        {text}
      </UiText>
      {withdraw && (
        <Link href={withdraw.href} asChild>
          <UiLinkButtonAccent size='sm' hitSlop={12}>
            {withdraw.label}
          </UiLinkButtonAccent>
        </Link>
      )}
    </View>
  )
}
