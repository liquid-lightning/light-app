import type { Msat, WithdrawReview } from '@repo/wallet-core'
import { Link, Stack } from 'expo-router'
import { Alert, Button } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { TargetCard } from '@/app-screens/app/components/TargetCard'
import { useStepBack } from '@/app-screens/app/hooks/use-step-back'
import {
  type MoveAmount,
  MoveForm,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveForm'
import { ADDRESS_EDGE } from '@/common/AddressText'
import { familyUi } from '@/common/chain-families'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { shortId } from '@/helpers/formatters'
import { UiText } from '@/ui/UiText'

type Props = {
  asset: LightningDisplayAsset
  native: LightningDisplayAsset
  address: string
  review: WithdrawReview
  sendable: Msat
  /** As set before, when the person comes back to change it. */
  amount: MoveAmount | undefined
  onBack: () => void
  onSubmit: (amount: MoveAmount) => void
}

/** How much goes from the node to the address. */
export function AmountStep({
  asset,
  native,
  address,
  review,
  sendable,
  amount,
  onBack,
  onSubmit,
}: Props) {
  const { t } = useTranslation()
  const { chain } = useLightningRouteChain()
  const { format } = useMsatFormat()
  const family = familyUi(chain.family)
  // An issued asset pays its fee from the fee balance, which must be above zero.
  const lacksFeeBalance = review.feeBalance === '0'

  useStepBack({ onBack })

  return (
    <>
      <Stack.Screen options={{ gestureEnabled: false, headerBackVisible: true }} />
      <MoveForm
        asset={asset}
        header={
          <TargetCard
            icon={family.Icon}
            title={shortId(address, ADDRESS_EDGE)}
            description={t('{{family}} address', { family: family.name })}
            isDisabled={false}
            onChange={onBack}
          />
        }
        availableLabel={t('Free on your node')}
        available={sendable}
        takesAll={asset.isNative}
        defaultAmount={amount}
        renderReview={() => {
          if (lacksFeeBalance) {
            return (
              <Alert status='warning'>
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>
                    {t(
                      'Network fees are paid in {{symbol}} from the fee balance. Top it up before sending.',
                      { symbol: native.symbol },
                    )}
                  </Alert.Title>
                  <Link
                    href={{
                      pathname: '/lightning/[chainId]/fee-balance',
                      params: { chainId: chain.id },
                    }}
                    asChild
                  >
                    <Button size='sm' className='mt-2 self-start'>
                      {t('Top up')}
                    </Button>
                  </Link>
                </Alert.Content>
              </Alert>
            )
          }

          const note = (() => {
            if (review.feeBalance !== null) {
              return t('The network fee comes from the fee balance, which has {{amount}}.', {
                amount: format(review.feeBalance, native),
              })
            }

            return review.reserve === null ? null : t('The reserve stays on your node.')
          })()

          return (
            note !== null && (
              <UiText variant='body-small' className='text-muted'>
                {note}
              </UiText>
            )
          )
        }}
        submitLabel={t('Continue')}
        isBlocked={lacksFeeBalance}
        onSubmit={onSubmit}
        isPending={false}
        failure={null}
      />
    </>
  )
}
