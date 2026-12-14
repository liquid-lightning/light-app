import {
  type ConfirmationRequest,
  LIQUID_DEFAULT_TARGET_BLOCKS,
  type SendTransferConfirmationData,
} from '@repo/wallet-core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useConfirmationEntry } from '@/app-screens/dapp-request/screens/DappRequest/components/confirmation-entry'
import { ConfirmationPage } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationPage'
import { ConfirmationDetails } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import {
  type ShownAsset,
  useKnownAsset,
} from '@/app-screens/dapp-request/screens/DappRequest/components/use-known-asset'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/components/use-respond'
import { AssetBalanceChanges } from '@/common/AssetBalanceChanges'
import { FeeSpeedPicker } from '@/common/FeeSpeedPicker'
import { TransferRecipient } from '@/common/TransferRecipient'

import { AssetsSection } from './DetailsParts'

type Props = { id: string; request: ConfirmationRequest; data: SendTransferConfirmationData }

/** A dapp asks this account to send a transfer it quoted; the fee speed is picked here. */
export function SendTransferRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const { isBusy } = useConfirmationEntry()
  const assetOf = useKnownAsset(data.assets)
  const [targetBlocks, setTargetBlocks] = useState<number>(LIQUID_DEFAULT_TARGET_BLOCKS)

  const { quotes, recipientAddress, recipientConfidential } = data.review
  const quote =
    quotes.find(candidate => candidate.targetBlocks === targetBlocks) ?? quotes[quotes.length - 1]
  const asset = assetOf(data.assetId)
  const feeAsset = assetOf(data.feeAssetId)
  const amount = BigInt(quote.amount)
  const fee = BigInt(quote.feeSats)

  const changeOf = (shown: ShownAsset, units: bigint, purpose: string) => ({
    id: shown.id,
    label: shown.label,
    note: purpose,
    amount: shown.amount(String(units), true),
  })

  const changes =
    asset.id === feeAsset.id
      ? [changeOf(asset, -(amount + fee), t('Payment and fee'))]
      : [changeOf(asset, -amount, t('Payment')), changeOf(feeAsset, -fee, t('Network fee'))]

  return (
    <ConfirmationPage
      request={request}
      network={data.network}
      title={t('Send {{amount}}', { amount: asset.amountWithLabel(quote.amount) })}
      statement={
        recipientConfidential ? t('To a confidential address.') : t('To an explicit address.')
      }
      signer={t('Signing with {{account}}', { account: data.account })}
      confirmLabel={t('Send')}
      onConfirm={() => respond({ targetBlocks: quote.targetBlocks })}
    >
      <AssetBalanceChanges changes={changes} />
      <TransferRecipient address={recipientAddress} isConfidential={recipientConfidential} />
      <FeeSpeedPicker
        value={quote.targetBlocks}
        quotes={quotes}
        isDisabled={isBusy}
        onChange={setTargetBlocks}
      />
      <ConfirmationDetails>
        <AssetsSection assets={[asset, feeAsset]} />
      </ConfirmationDetails>
    </ConfirmationPage>
  )
}
