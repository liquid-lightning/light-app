import { Link } from 'expo-router'
import { Alert, Button, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { useFeeBalance } from '@/app-screens/app/hooks/use-fee-balance'
import { useMsatFormat } from '@/common/lightning/use-msat-format'

type Props = {
  /** The network whose node's fee balance this is, with the account. */
  scopedChain: ScopedChain
  /** The link to the fee balance top-up; off on that page itself. */
  showsTopUp?: boolean
}

/**
 * The node's fee balance, with a link to top it up and a warning while it is
 * short (light-app `AssetFeeBalanceRow`).
 */
export function FeeBalanceRow({ scopedChain: { chain, scope }, showsTopUp = true }: Props) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const { native, balance, isShort, shortReason } = useFeeBalance(scope)

  if (!native) return null

  return (
    <View className='gap-3'>
      <ListGroup>
        <ListGroup.Item>
          <ListGroup.ItemContent>
            <ListGroup.ItemDescription>
              {t('Fee balance ({{symbol}})', { symbol: native.symbol })}
            </ListGroup.ItemDescription>
            <ListGroup.ItemTitle>{format(balance ?? null, native)}</ListGroup.ItemTitle>
          </ListGroup.ItemContent>
          {showsTopUp && (
            <ListGroup.ItemSuffix>
              <Link
                href={{
                  pathname: '/lightning/[chainId]/fee-balance',
                  params: { chainId: chain.id },
                }}
                asChild
              >
                <Button variant='ghost' size='sm'>
                  <Button.Label>{t('Top up')}</Button.Label>
                </Button>
              </Link>
            </ListGroup.ItemSuffix>
          )}
        </ListGroup.Item>
      </ListGroup>
      {isShort && shortReason !== null && (
        <Alert status='warning'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{shortReason}</Alert.Title>
          </Alert.Content>
        </Alert>
      )}
    </View>
  )
}
