import type { PortfolioAsset } from '@repo/wallet-core'
import { ListGroup, Separator } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiText } from '@/ui/UiText'

import { useShownAsset } from '../hooks/use-shown-asset'

type Props = {
  asset: PortfolioAsset
  /** The asset the network fee is paid in. */
  feeAsset: PortfolioAsset
  amountSats: string
  feeSats: string
  /** Names what each row pays for; without it, a row notes only an unlisted asset. */
  showsPurpose: boolean
}

/**
 * What the transfer takes from the balances: one row when the fee is paid in
 * the sent asset, else the payment and the fee apart.
 */
export function BalanceChanges({ asset, feeAsset, amountSats, feeSats, showsPurpose }: Props) {
  const { t } = useTranslation()
  const amount = BigInt(amountSats)
  const fee = BigInt(feeSats)

  return (
    <View className='gap-2'>
      <UiText variant='title-small'>{t('Balance changes')}</UiText>
      <ListGroup>
        {(() => {
          if (asset.rawAssetId === feeAsset.rawAssetId) {
            return (
              <AmountRow
                asset={asset}
                amountSats={String(-(amount + fee))}
                purpose={showsPurpose ? t('Payment and fee') : undefined}
              />
            )
          }

          return (
            <>
              <AmountRow
                asset={asset}
                amountSats={String(-amount)}
                purpose={showsPurpose ? t('Payment') : undefined}
              />
              <Separator />
              <AmountRow
                asset={feeAsset}
                amountSats={String(-fee)}
                purpose={showsPurpose ? t('Network fee') : undefined}
              />
            </>
          )
        })()}
      </ListGroup>
    </View>
  )
}

type RowProps = { asset: PortfolioAsset; amountSats: string; purpose: string | undefined }

function AmountRow({ asset, amountSats, purpose }: RowProps) {
  const shown = useShownAsset()

  return (
    <ListGroup.Item>
      <ListGroup.ItemPrefix>
        <UiAvatarInitial size='sm' name={asset.symbol} />
      </ListGroup.ItemPrefix>
      <ListGroup.ItemContent>
        <ListGroup.ItemTitle numberOfLines={1}>{asset.symbol}</ListGroup.ItemTitle>
        {purpose !== undefined && <ListGroup.ItemDescription>{purpose}</ListGroup.ItemDescription>}
      </ListGroup.ItemContent>
      <ListGroup.ItemSuffix>
        <UiText variant='body-medium'>{shown.signedAmount(asset, amountSats)}</UiText>
      </ListGroup.ItemSuffix>
    </ListGroup.Item>
  )
}
