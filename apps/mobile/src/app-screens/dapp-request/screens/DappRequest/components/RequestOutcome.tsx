import {
  type ConfirmationOutcome,
  type ConfirmationRequest,
  type DappRequester,
  isLightningPaymentReceipt,
  type LightningPaymentReceiptData,
  type TransactionReceiptData,
  WALLET_RPC_ERROR_REASONS,
  type WalletRpcErrorReason,
} from '@repo/wallet-core'
import { Alert, Button, ListGroup, SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { AssetBalanceChanges } from '@/common/AssetBalanceChanges'
import { CopyCard } from '@/common/CopyCard'
import { dappHost } from '@/common/DappRequesterIdentity'
import { ExplorerButton } from '@/common/ExplorerButton'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { walletCore } from '@/core/wallet'

import { useKnownAsset } from '../hooks/use-known-asset'
import { ConfirmationLayout } from './ConfirmationLayout'
import { ConfirmationNote, ConfirmationRow } from './ConfirmationParts'

type Props = { id: string; request: ConfirmationRequest; outcome: ConfirmationOutcome }

/** How an approved request ended: its receipt, or why it failed. Closing it dismisses the entry. */
export function RequestOutcome({ id, request, outcome }: Props) {
  const { requester } = request
  const close = () => walletCore.confirmations.dismiss(id)

  if ('receipt' in outcome) {
    const { receipt } = outcome

    if (isLightningPaymentReceipt(receipt)) {
      return <LightningPaymentReceipt receipt={receipt} requester={requester} onDone={close} />
    }

    return <TransactionReceipt receipt={receipt} requester={requester} onDone={close} />
  }

  return (
    <ConfirmationFailure
      message={outcome.error}
      reason={outcome.reason}
      requester={requester}
      onClose={close}
    />
  )
}

function TransactionReceipt({
  receipt,
  requester,
  onDone,
}: {
  receipt: TransactionReceiptData
  requester?: DappRequester
  onDone: () => void
}) {
  const { t } = useTranslation()
  const shownAsset = useKnownAsset(receipt.assets)
  const host = requester === undefined ? undefined : dappHost(requester)
  const { txid, explorerUrl } = receipt

  const statement = (() => {
    if (txid !== undefined) {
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
    <ConfirmationLayout
      requester={requester}
      network={receipt.network}
      title={txid === undefined ? t('Signed and returned') : t('Transaction sent')}
      statement={statement}
      footer={
        <Button onPress={onDone}>
          <Button.Label>{t('Done')}</Button.Label>
        </Button>
      }
    >
      <AssetBalanceChanges
        title={txid === undefined ? t('If the dapp sends the transaction') : undefined}
        changes={receipt.changes.map(change => {
          const asset = shownAsset(change.asset)

          return {
            id: change.asset,
            label: asset.label,
            note: asset.note,
            amount: asset.amount(change.amount, true),
          }
        })}
      />

      <ListGroup>
        <ConfirmationRow label={t('Network fee')} value={receipt.fee} />
      </ListGroup>

      {(() => {
        if (txid === undefined) {
          return (
            <ConfirmationNote tone='info'>
              {t(
                'The transaction shows up in the account activity once the dapp sends the transaction.',
              )}
            </ConfirmationNote>
          )
        }

        return (
          <>
            <CopyCard
              label={t('Transaction ID')}
              value={txid}
              copiedMessage={t('Transaction ID copied')}
            />
            {explorerUrl !== undefined && (
              <ExplorerButton label={t('View on explorer')} url={explorerUrl} />
            )}
          </>
        )
      })()}
    </ConfirmationLayout>
  )
}

/**
 * How a dapp's Lightning payment ended: paid, or still in flight, where the account's activity
 * tells the outcome later. Amounts wait for the node's asset list only while it can name the asset.
 */
function LightningPaymentReceipt({
  receipt,
  requester,
  onDone,
}: {
  receipt: LightningPaymentReceiptData
  requester?: DappRequester
  onDone: () => void
}) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const assets = useLightningAssets(receipt.scope)
  const isComplete = receipt.status === 'complete'

  return (
    <ConfirmationLayout
      requester={requester}
      network={receipt.network}
      title={isComplete ? t('Paid') : t('Payment in progress')}
      statement={
        isComplete
          ? undefined
          : t('The payment is still on its way. The account activity shows how it ends.')
      }
      footer={
        <Button onPress={onDone}>
          <Button.Label>{t('Done')}</Button.Label>
        </Button>
      }
    >
      {(() => {
        if (!assets.find(receipt.assetId) && assets.providerAssets.isPending) {
          return (
            <SkeletonGroup className='gap-2' accessibilityLabel={t('Loading')}>
              <SkeletonGroup.Item className='h-5 w-1/3 rounded-md' />
              <SkeletonGroup.Item className='h-16 w-full rounded-3xl' />
            </SkeletonGroup>
          )
        }

        const asset = assets.assetOf(receipt.assetId)

        return (
          <View className='gap-4'>
            <AssetBalanceChanges
              changes={[
                {
                  id: receipt.assetId,
                  label: asset.symbol,
                  note: t('Payment'),
                  amount: format(receipt.amount, asset, { sign: 'out' }),
                },
              ]}
            />
            {isComplete && (
              <ListGroup>
                <ConfirmationRow
                  label={t('Fee')}
                  value={format(receipt.fee, asset, { full: true })}
                />
              </ListGroup>
            )}
          </View>
        )
      })()}

      <CopyCard
        label={t('Payment hash')}
        value={receipt.paymentHash}
        copiedMessage={t('Payment hash copied')}
      />
    </ConfirmationLayout>
  )
}

/**
 * The request did not go through. A reason the app has copy for reads in the active language;
 * any other keeps the core's own words.
 */
function ConfirmationFailure({
  message,
  reason,
  requester,
  onClose,
}: {
  message: string
  reason?: WalletRpcErrorReason
  requester?: DappRequester
  onClose: () => void
}) {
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
  const description = (reason === undefined ? undefined : copy[reason]) ?? message

  return (
    <ConfirmationLayout
      requester={requester}
      title={t('The request failed')}
      footer={
        <Button variant='secondary' onPress={onClose}>
          <Button.Label>{t('Close')}</Button.Label>
        </Button>
      }
    >
      <Alert status='danger'>
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Description>{description}</Alert.Description>
        </Alert.Content>
      </Alert>
    </ConfirmationLayout>
  )
}
