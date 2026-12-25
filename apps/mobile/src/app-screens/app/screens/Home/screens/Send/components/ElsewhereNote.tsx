import type { Holding } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { splitOf, tokenSplitOf } from '@/app-screens/app/screens/Home/asset-lightning'
import { displayAssetOf, positionOf } from '@/app-screens/app/screens/Home/holdings'
import { useAssetActions } from '@/app-screens/app/screens/Home/hooks/use-asset-actions'
import { useFormatAmount } from '@/app-screens/app/screens/Home/hooks/use-format-amount'
import { scaleUnits, type Token } from '@/app-screens/app/screens/Home/tokens'
import { baseUnitsToMsat } from '@/common/lightning/msat-units'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import UiLinkButtonAccent from '@/ui/UiLinkButton/accent'
import { UiText } from '@/ui/UiText'

/**
 * What of the token an address can't be paid with: on its other networks, in Lightning, or on the
 * node, from where it can move to the wallet. Nothing when the network's wallet holds all of it.
 */
export function ElsewhereNote({ token, holding }: { token: Token; holding: Holding }) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const actionsOf = useAssetActions()
  const split = splitOf(holding)

  const { format: formatUnits, unitOf } = useFormatAmount()
  const isInNode = split !== null && (split.lightning !== '0' || split.node !== '0')
  const isElsewhere =
    BigInt(token.total) > BigInt(scaleUnits(holding.total, holding.decimals, token.decimals))

  if (!isInNode && !isElsewhere) return null

  const amountOf = (amount: string) => format(baseUnitsToMsat(amount), displayAssetOf(holding))
  const withdraw = actionsOf(holding).find(({ id }) => id === 'withdraw')

  const text = (() => {
    if (isElsewhere || !split) {
      const inWallet = positionOf(holding, 'onchain')?.amount ?? '0'
      const others =
        BigInt(token.total) - BigInt(scaleUnits(inWallet, holding.decimals, token.decimals))
      const amount = `${formatUnits(others.toString(), token)} ${unitOf(token)}`
      const whole = tokenSplitOf(token)

      return whole && (whole.lightning !== '0' || whole.node !== '0')
        ? t('Your other {{amount}} are on other networks and in Lightning.', { amount })
        : t('Your other {{amount}} are on other networks.', { amount })
    }

    const lightning = amountOf(split.lightning)
    const node = amountOf(split.node)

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
