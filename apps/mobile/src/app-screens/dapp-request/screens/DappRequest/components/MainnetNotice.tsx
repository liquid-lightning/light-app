import { type ConfirmationRequest, isTestChain } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Alert } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { walletQueries } from '@/api/modules/wallet'

type Props = {
  chain: ConfirmationRequest['chain']
  /** The one asset it sends; none when it moves several, or what it moves has no name. */
  symbol?: string
}

/** A transaction with real coins while Home shows the test ones; nothing for any other. */
export function MainnetNotice({ chain, symbol }: Props) {
  const { t } = useTranslation()
  const isHomeOnTest = useQuery(walletQueries.chains()).data?.isTest ?? false

  if (!isHomeOnTest || !chain || isTestChain(chain.id)) return null

  const description =
    symbol === undefined
      ? t('This moves real money, although Home is showing test networks.')
      : t('This sends real {{symbol}}, although Home is showing test networks.', { symbol })

  return (
    <Alert status='warning'>
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{t('Mainnet transaction')}</Alert.Title>
        <Alert.Description>{description}</Alert.Description>
      </Alert.Content>
    </Alert>
  )
}
