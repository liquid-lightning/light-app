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
  const family = familyUi(chain.family)
  // An issued asset's fee is paid in the native coin, which the node has too little of.
  const lacksFees = review.nativeTopUp !== null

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
          if (lacksFees) {
            return (
              <Alert status='warning'>
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>
                    {t(
                      'Your node needs {{symbol}} to pay the network fee. Top it up before sending.',
                      { symbol: native.symbol },
                    )}
                  </Alert.Title>
                  <Link
                    href={{
                      pathname: '/lightning/[chainId]/move',
                      params: { chainId: chain.id, assetId: native.assetId, direction: 'in' },
                    }}
                    asChild
                  >
                    <Button size='sm' className='mt-2 self-start'>
                      {t('Top up your node')}
                    </Button>
                  </Link>
                </Alert.Content>
              </Alert>
            )
          }

          return (
            review.reserve !== null && (
              <UiText variant='body-small' className='text-muted'>
                {t('The reserve stays on your node.')}
              </UiText>
            )
          )
        }}
        submitLabel={t('Continue')}
        isBlocked={lacksFees}
        onSubmit={onSubmit}
        isPending={false}
        failure={null}
      />
    </>
  )
}
