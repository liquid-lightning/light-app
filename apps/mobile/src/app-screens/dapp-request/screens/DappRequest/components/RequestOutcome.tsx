import {
  type ConfirmationOutcome,
  type ConfirmationRequest,
  isLightningPaymentReceipt,
  type LightningPaymentReceiptData,
  type TransactionReceiptData,
  WALLET_RPC_ERROR_REASONS,
  type WalletRpcErrorReason,
} from '@repo/wallet-core'
import { Button } from 'heroui-native'
import { ArrowUpRightIcon, PenLineIcon, XIcon, ZapIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { AssetBalanceChanges } from '@/common/AssetBalanceChanges'
import { CopyFactRow } from '@/common/CopyFactRow'
import { dappHost, dappName } from '@/common/DappRequesterIdentity'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import { ExplorerLink } from '@/common/ExplorerLink'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { MoneyHead, MoneyHeadSkeleton, MoneyMark } from '@/common/MoneyHead'
import { walletCore } from '@/core/wallet'
import { useAppPaddings } from '@/theme/utils'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { useKnownAsset } from '../hooks/use-known-asset'

type Props = { id: string; request: ConfirmationRequest; outcome: ConfirmationOutcome }

/**
 * How an approved request ended, as the wallet's own transaction page tells it: its receipt, or
 * why it failed. Closing it dismisses the entry.
 */
export function RequestOutcome({ id, request, outcome }: Props) {
  const { t } = useTranslation()
  const close = () => walletCore.confirmations.dismiss(id)

  if (!('receipt' in outcome)) {
    return (
      <OutcomePage closeLabel={t('Close')} onClose={close}>
        <Failure message={outcome.error} reason={outcome.reason} />
      </OutcomePage>
    )
  }

  const { receipt } = outcome

  return (
    <OutcomePage closeLabel={t('Done')} onClose={close}>
      {(() => {
        if (isLightningPaymentReceipt(receipt)) {
          return <LightningPaymentReceipt receipt={receipt} request={request} />
        }

        return <TransactionReceipt receipt={receipt} request={request} />
      })()}
    </OutcomePage>
  )
}

function OutcomePage({
  children,
  closeLabel,
  onClose,
}: {
  children: ReactNode
  closeLabel: string
  onClose: () => void
}) {
  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()

  return (
    <View className='bg-background flex-1' style={{ paddingTop: insets.top }}>
      <UiPage contentInsetAdjustmentBehavior='never' className='gap-5 pt-10'>
        {children}
      </UiPage>
      <View
        style={{
          paddingTop: 8,
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
          paddingBottom: insets.bottom + 16,
        }}
      >
        <Button size='lg' variant='tertiary' onPress={onClose}>
          {closeLabel}
        </Button>
      </View>
    </View>
  )
}

/** Who asked: the dapp's host, or the name it gives itself. */
function RequestedByRow({ requester }: Pick<ConfirmationRequest, 'requester'>) {
  const { t } = useTranslation()

  if (!requester) return null

  return (
    <DetailRow label={t('Requested by')} value={dappHost(requester) ?? dappName(requester, t)} />
  )
}

function TransactionReceipt({
  receipt,
  request,
}: {
  receipt: TransactionReceiptData
  request: ConfirmationRequest
}) {
  const { t } = useTranslation()
  const shownAsset = useKnownAsset(receipt.assets, request.chain)
  const { requester } = request
  const host = requester === undefined ? undefined : dappHost(requester)
  const { txid, explorerUrl } = receipt
  const isSent = txid !== undefined

  const changes = receipt.changes.map(change => {
    const asset = shownAsset(change.asset)

    return {
      id: asset.assetId,
      label: asset.label,
      note: asset.warning,
      isWarning: true,
      amount: asset.amount(change.amount, true),
    }
  })
  const [onlyChange, ...otherChanges] = changes
  // One asset moved: its change is the page's amount, and a list would repeat it.
  const isSingle = onlyChange !== undefined && otherChanges.length === 0 && !onlyChange.note

  const description = (() => {
    if (isSent) {
      return t('Sent to {{network}}. Waiting for the confirmation.', { network: receipt.network })
    }
    if (host === undefined) {
      return t('The dapp now holds the signature and decides when the transaction goes out.')
    }

    return t('{{host}} now holds the signature and decides when the transaction goes out.', {
      host,
    })
  })()

  return (
    <>
      <MoneyHead
        mark={<MoneyMark icon={isSent ? ArrowUpRightIcon : PenLineIcon} />}
        label={isSent ? t('Transaction sent') : t('Signed and returned')}
        {...(isSingle && { amount: { value: onlyChange.amount, unit: onlyChange.label } })}
        description={description}
      />

      {!isSingle && (
        <AssetBalanceChanges
          title={isSent ? undefined : t('If the dapp sends the transaction')}
          changes={changes}
        />
      )}

      <DetailList>
        {requester !== undefined && <RequestedByRow requester={requester} />}
        <DetailRow label={t('Network fee')} value={receipt.fee} />
        {isSent && (
          <CopyFactRow
            label={t('Transaction ID')}
            value={txid}
            copiedMessage={t('Transaction ID copied')}
          />
        )}
      </DetailList>

      {isSent && explorerUrl !== undefined && <ExplorerLink url={explorerUrl} />}
    </>
  )
}

/**
 * How a dapp's Lightning payment ended: paid, or still in flight, where the account's activity
 * tells the outcome later. Amounts wait for the node's asset list only while it can name the asset.
 */
function LightningPaymentReceipt({
  receipt,
  request,
}: {
  receipt: LightningPaymentReceiptData
  request: ConfirmationRequest
}) {
  const { t } = useTranslation()
  const { format, unitLabel } = useMsatFormat()
  const assets = useLightningAssets(receipt.scope)
  const isComplete = receipt.status === 'complete'

  if (!assets.find(receipt.assetId) && assets.providerAssets.isPending) {
    return (
      <UiSkeleton label={t('Loading')}>
        <MoneyHeadSkeleton hasDescription />
      </UiSkeleton>
    )
  }

  const asset = assets.assetOf(receipt.assetId)

  return (
    <>
      <MoneyHead
        mark={<MoneyMark icon={ZapIcon} tone='accent' isFilled isPending={!isComplete} />}
        label={isComplete ? t('Paid') : t('Payment in progress')}
        amount={{
          value: format(receipt.amount, asset, { bare: true, sign: 'out', hideable: false }),
          unit: unitLabel(asset),
        }}
        {...(!isComplete && {
          description: t(
            'The payment is still on its way. The account activity shows how it ends.',
          ),
        })}
      />
      <DetailList>
        {request.requester !== undefined && <RequestedByRow requester={request.requester} />}
        <DetailRow label={t('Network')} value={receipt.network} />
        {isComplete && (
          <DetailRow
            label={t('Fee')}
            value={format(receipt.fee, asset, { full: true, hideable: false })}
          />
        )}
        <CopyFactRow
          label={t('Payment hash')}
          value={receipt.paymentHash}
          copiedMessage={t('Payment hash copied')}
        />
      </DetailList>
    </>
  )
}

/**
 * The request did not go through. A reason the app has copy for reads in the active language;
 * any other keeps the core's own words.
 */
function Failure({ message, reason }: { message: string; reason?: WalletRpcErrorReason }) {
  const { t } = useTranslation()
  const copy: Partial<Record<WalletRpcErrorReason, string>> = {
    [WALLET_RPC_ERROR_REASONS.UNSUPPORTED_ACCOUNT]: t(
      'Contract actions are available on the first account only. Switch to it and try again.',
    ),
    [WALLET_RPC_ERROR_REASONS.INVALID_PSBT_REQUEST]: t(
      "The dapp's transaction can't be signed by this wallet. Ask the dapp to build it again.",
    ),
    [WALLET_RPC_ERROR_REASONS.WALLET_PSBT_SIGNING_FAILED]: t(
      "Couldn't sign the transaction. Nothing was sent.",
    ),
    [WALLET_RPC_ERROR_REASONS.UNSUPPORTED_MESSAGE_SIGNING_PROTOCOL]: t(
      'The dapp asked for a kind of message signature this wallet does not make.',
    ),
    [WALLET_RPC_ERROR_REASONS.UNSUPPORTED_MEMO]: t(
      "The dapp asked to attach a memo to the payment, which this wallet doesn't support.",
    ),
    [WALLET_RPC_ERROR_REASONS.INVALID_LIGHTNING_REQUEST]: t(
      "The dapp's Lightning request can't be paid by this wallet.",
    ),
    [WALLET_RPC_ERROR_REASONS.LIGHTNING_NOT_ENABLED]: t(
      'Lightning is off for this account. Turn it on in Settings and try again.',
    ),
    [WALLET_RPC_ERROR_REASONS.LIGHTNING_NOT_FOUND]: t('No such invoice or payment on this node.'),
    [WALLET_RPC_ERROR_REASONS.LIGHTNING_OUTCOME_UNKNOWN]: t(
      'The payment may have gone out. Check the account activity before paying again.',
    ),
    [WALLET_RPC_ERROR_REASONS.LIGHTNING_PAYMENT_FAILED]: t(
      "The payment didn't go through. Nothing was paid.",
    ),
    [WALLET_RPC_ERROR_REASONS.LIGHTNING_UNAVAILABLE]: t(
      "The Lightning node isn't available right now. Try again in a moment.",
    ),
  }

  return (
    <MoneyHead
      mark={<MoneyMark icon={XIcon} tone='danger' />}
      label={t('The request failed')}
      description={(reason === undefined ? undefined : copy[reason]) ?? message}
    />
  )
}
