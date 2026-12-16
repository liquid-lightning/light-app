import {
  type ConfirmationOutcome,
  type ConfirmationRequest,
  type DappRequester,
  type TransactionReceiptData,
  WALLET_RPC_ERROR_REASONS,
  type WalletRpcErrorReason,
} from '@repo/wallet-core'
import { Alert, Button, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { AssetBalanceChanges } from '@/common/AssetBalanceChanges'
import { CopyCard } from '@/common/CopyCard'
import { dappHost } from '@/common/DappRequesterIdentity'
import { ExplorerButton } from '@/common/ExplorerButton'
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
    return <TransactionReceipt receipt={outcome.receipt} requester={requester} onDone={close} />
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
