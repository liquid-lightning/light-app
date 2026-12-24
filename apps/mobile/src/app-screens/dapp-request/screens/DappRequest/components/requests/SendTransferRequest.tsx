import {
  type ConfirmationRequest,
  DEFAULT_FEE_SPEED,
  type FeeSpeed,
  type FeeSpeedChoice,
  LIQUID_FAMILY,
  type SendTransferConfirmationData,
} from '@repo/wallet-core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmationPage } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationPage'
import { ConfirmationDetails } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import { MainnetNotice } from '@/app-screens/dapp-request/screens/DappRequest/components/MainnetNotice'
import { useConfirmationEntry } from '@/app-screens/dapp-request/screens/DappRequest/confirmation-entry'
import {
  type ShownAsset,
  useKnownAsset,
} from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-known-asset'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-respond'
import { useSignerName } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-signer-name'
import { AssetBalanceChanges } from '@/common/AssetBalanceChanges'
import { FamilyFeeDetails } from '@/common/chain-families'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import { FeeSpeedRow } from '@/common/FeeSpeedRow'
import { TransferRecipient } from '@/common/TransferRecipient'

import { AssetsSection } from './DetailsParts'

type Props = { id: string; request: ConfirmationRequest; data: SendTransferConfirmationData }

/** A dapp asks this account to send a transfer it quoted; the fee speed is picked here. */
export function SendTransferRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const signerName = useSignerName()
  const { isBusy } = useConfirmationEntry()
  const assetOf = useKnownAsset(data.assets, request.chain)
  const [speed, setSpeed] = useState<FeeSpeed>(DEFAULT_FEE_SPEED)

  const { quotes, recipientAddress, recipientConfidential } = data.review
  const quote = quotes.find(candidate => candidate.speed === speed) ?? quotes[quotes.length - 1]
  const asset = assetOf(data.assetId)
  const feeAsset = assetOf(data.feeAssetId)
  const amount = BigInt(quote.amount)
  const fee = BigInt(quote.feeSats)

  const changeOf = (shown: ShownAsset, units: bigint, purpose: string) => ({
    id: shown.assetId,
    label: shown.label,
    note: shown.warning ?? purpose,
    isWarning: shown.warning !== undefined,
    amount: shown.amount(String(units), true),
  })

  const changes =
    asset.id === feeAsset.id
      ? [changeOf(asset, -(amount + fee), t('Payment and fee'))]
      : [changeOf(asset, -amount, t('Payment')), changeOf(feeAsset, -fee, t('Network fee'))]

  return (
    <ConfirmationPage
      request={request}
      notice={<MainnetNotice chain={request.chain} symbol={asset.label} />}
      title={t('Send {{amount}}', { amount: asset.amountWithLabel(quote.amount) })}
      statement={
        recipientConfidential ? t('To a confidential address.') : t('To an explicit address.')
      }
      signer={t('Signing with {{account}}', { account: signerName(data) })}
      confirmLabel={t('Send')}
      onConfirm={() => respond({ speed: quote.speed } satisfies FeeSpeedChoice)}
    >
      <AssetBalanceChanges changes={changes} />
      <TransferRecipient
        recipient={{
          address: recipientAddress,
          family: LIQUID_FAMILY,
          details: { confidential: recipientConfidential },
        }}
      />
      <DetailList>
        <DetailRow label={t('Network fee')} value={feeAsset.amountWithLabel(quote.feeSats)} />
        <FeeSpeedRow
          value={quote.speed}
          options={quotes.map(candidate => ({
            fee: candidate.feeSats,
            speed: candidate.speed,
            wait: (
              <FamilyFeeDetails
                fee={{
                  family: LIQUID_FAMILY,
                  details: {
                    feeRateSatPerKvb: candidate.feeRateSatPerKvb,
                    targetBlocks: candidate.targetBlocks,
                  },
                }}
              />
            ),
          }))}
          isDisabled={isBusy}
          onChange={setSpeed}
        />
      </DetailList>
      <ConfirmationDetails>
        <AssetsSection assets={[asset, feeAsset]} />
      </ConfirmationDetails>
    </ConfirmationPage>
  )
}
