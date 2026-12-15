import {
  type ConfirmationOutcome,
  type ConfirmationRequest,
  type DappRequester,
  type TransactionReceiptData,
} from '@repo/wallet-core'
import * as Clipboard from 'expo-clipboard'
import { openBrowserAsync } from 'expo-web-browser'
import { Alert, Button, ListGroup } from 'heroui-native'
import { CopyIcon, ExternalLinkIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { AssetBalanceChanges } from '@/common/AssetBalanceChanges'
import { dappHost } from '@/common/DappRequesterIdentity'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { walletCore } from '@/core/wallet'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

import { useKnownAsset } from '../hooks/use-known-asset'
import { ConfirmationLayout } from './ConfirmationLayout'
import { ConfirmationNote, ConfirmationRow, ConfirmationSection } from './ConfirmationParts'

const log = logger.child({ module: 'dapp-request' })

type Props = { id: string; request: ConfirmationRequest; outcome: ConfirmationOutcome }

/** How an approved request ended: its receipt, or why it failed. Closing it dismisses the entry. */
export function RequestOutcome({ id, request, outcome }: Props) {
  const { requester } = request
  const close = () => walletCore.confirmations.dismiss(id)

  if ('receipt' in outcome) {
    return <TransactionReceipt receipt={outcome.receipt} requester={requester} onDone={close} />
  }

  return <ConfirmationFailure message={outcome.error} requester={requester} onClose={close} />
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

  const copyTxid = async (value: string) => {
    try {
      await Clipboard.setStringAsync(value)

      void emitter.emit('success', { message: t('Transaction ID copied') })
    } catch {
      void emitter.emit('error', { message: t("Couldn't copy to the clipboard.") })
    }
  }

  const openExplorer = (url: string) => {
    openBrowserAsync(url).catch((error: unknown) => {
      log.error('Opening the explorer failed', error)
    })
  }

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

      {txid === undefined && (
        <ConfirmationNote tone='info'>
          {t(
            'The transaction shows up in the account activity once the dapp sends the transaction.',
          )}
        </ConfirmationNote>
      )}
      {txid !== undefined && (
        <ConfirmationSection
          title={t('Transaction ID')}
          aside={
            explorerUrl !== undefined && (
              <Button variant='ghost' size='sm' onPress={() => openExplorer(explorerUrl)}>
                <Button.Label>{t('View on explorer')}</Button.Label>
                <UiLucideIcon as={ExternalLinkIcon} size={14} className='text-foreground' />
              </Button>
            )
          }
        >
          <ListGroup.Item
            onPress={() => void copyTxid(txid)}
            accessibilityRole='button'
            accessibilityHint={t('Copy')}
          >
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle selectable className='font-mono text-sm'>
                {txid}
              </ListGroup.ItemTitle>
            </ListGroup.ItemContent>
            <ListGroup.ItemSuffix>
              <UiLucideIcon as={CopyIcon} size={18} className='text-muted' />
            </ListGroup.ItemSuffix>
          </ListGroup.Item>
        </ConfirmationSection>
      )}
    </ConfirmationLayout>
  )
}

/** The request was approved but did not go through; the core words the reason for the user. */
function ConfirmationFailure({
  message,
  requester,
  onClose,
}: {
  message: string
  requester?: DappRequester
  onClose: () => void
}) {
  const { t } = useTranslation()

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
          <Alert.Description>{message}</Alert.Description>
        </Alert.Content>
      </Alert>
    </ConfirmationLayout>
  )
}
