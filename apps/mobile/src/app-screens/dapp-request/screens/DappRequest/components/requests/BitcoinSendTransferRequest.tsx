import {
  BITCOIN_FAMILY,
  BITCOIN_NATIVE_ASSET,
  type BitcoinSendTransferConfirmationData,
  type ConfirmationRequest,
  DEFAULT_FEE_SPEED,
  type FeeSpeed,
} from '@repo/wallet-core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmationPage } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationPage'
import { useConfirmationEntry } from '@/app-screens/dapp-request/screens/DappRequest/confirmation-entry'
import { useBitcoinAmount } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-bitcoin-amount'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-respond'
import { AssetBalanceChanges } from '@/common/AssetBalanceChanges'
import { FeeSpeedPicker, feeSpeedOptionsOf } from '@/common/FeeSpeedPicker'
import { TransferRecipient } from '@/common/TransferRecipient'

type Props = { id: string; request: ConfirmationRequest; data: BitcoinSendTransferConfirmationData }

/** A dapp asks this account to send bitcoin; the fee speed is picked here. */
export function BitcoinSendTransferRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const { isBusy } = useConfirmationEntry()
  const btc = useBitcoinAmount()
  const [speed, setSpeed] = useState<FeeSpeed>(DEFAULT_FEE_SPEED)

  const { quotes } = data
  const quote = quotes.find(candidate => candidate.speed === speed) ?? quotes[quotes.length - 1]
  // The wallet pays the fee from the same coin: one row for both.
  const spent = quote === undefined ? BigInt(data.amount) : BigInt(data.amount) + BigInt(quote.fee)

  return (
    <ConfirmationPage
      request={request}
      network={data.network}
      title={t('Send {{amount}}', { amount: btc.amountWithLabel(data.amount) })}
      signer={t('Signing with {{account}}', { account: data.account })}
      confirmLabel={t('Send')}
      onConfirm={() => respond({ speed: quote?.speed ?? DEFAULT_FEE_SPEED })}
    >
      <AssetBalanceChanges
        changes={[
          {
            id: BITCOIN_NATIVE_ASSET.symbol,
            label: BITCOIN_NATIVE_ASSET.symbol,
            note: t('Payment and fee'),
            amount: btc.amount(String(-spent), true),
          },
        ]}
      />
      <TransferRecipient
        recipient={{ address: data.recipientAddress, family: BITCOIN_FAMILY, details: {} }}
      />
      {quote && (
        <FeeSpeedPicker
          value={quote.speed}
          options={feeSpeedOptionsOf(quotes)}
          isDisabled={isBusy}
          onChange={setSpeed}
        />
      )}
    </ConfirmationPage>
  )
}
