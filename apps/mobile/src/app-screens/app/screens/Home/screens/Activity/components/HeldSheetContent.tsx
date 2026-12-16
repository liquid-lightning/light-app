import { type HeldTransaction, hostOf, type WalletScope } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Alert, Chip } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletMutations } from '@/api/modules/wallet'
import { TransactionSheetContent } from '@/app-screens/app/screens/Home/components/TransactionSheetContent'
import { useActionLabel } from '@/app-screens/app/screens/Home/hooks/use-action-label'
import { useActivityAmounts } from '@/app-screens/app/screens/Home/hooks/use-activity-amounts'
import { CopyCard } from '@/common/CopyCard'
import { DetailRow } from '@/common/DetailRow'
import { emitter } from '@/core'
import { assetReference } from '@/helpers/caip'
import { formatDateDiff } from '@/helpers/formatters'
import UiButtonPending from '@/ui/UiButton/pending'

type Props = {
  held: HeldTransaction
  /** The account and network the transaction is on. */
  scope: WalletScope
  /** Called once the coins are released and the transaction is gone. */
  onReleased: () => void
}

/** A held transaction's details, with the release of its locked coins. */
export function HeldSheetContent({ held, scope, onReleased }: Props) {
  const { t } = useTranslation()
  const amounts = useActivityAmounts(scope)
  const actionLabel = useActionLabel()
  const release = useMutation(walletMutations.releaseHeldTransaction())

  const [holding] = held.holding
  const unlistedAssetIds = [
    ...new Set(held.holding.map(entry => entry.assetId).filter(id => !amounts.isListed(id))),
  ]

  // The mutation cache records the failure; this sheet only tells the user.
  const releaseCoins = async () => {
    try {
      await release.mutateAsync({ ...scope, txid: held.txid })
      onReleased()
    } catch {
      void emitter.emit('error', { message: t("Couldn't release the coins. Try again.") })
    }
  }

  return (
    <TransactionSheetContent
      headline={holding ? amounts.formatAmount(holding.amount, holding.assetId, false) : ''}
      rows={
        <>
          <DetailRow label={t('Dapp')} value={hostOf(held.origin) ?? held.origin} />
          <DetailRow label={t('Action')} value={actionLabel(held.action)} />
          <DetailRow label={t('Status')}>
            <Chip size='sm' color='warning'>
              {t('Signed, not sent')}
            </Chip>
          </DetailRow>
          <DetailRow label={t('Signed')} value={formatDateDiff(new Date(held.at))} />
          {held.holding.map(entry => (
            <DetailRow
              key={entry.assetId}
              label={t('Locked')}
              value={amounts.formatAmount(entry.amount, entry.assetId, false)}
            />
          ))}
        </>
      }
      copies={
        <>
          {unlistedAssetIds.map(assetId => (
            <CopyCard
              key={assetId}
              label={t('Asset ID')}
              value={assetReference(assetId)}
              copiedMessage={t('Asset ID copied')}
              note={t('No verified registry entry. The amount is in raw units.')}
            />
          ))}
          <CopyCard
            label={t('Transaction ID')}
            value={held.txid}
            copiedMessage={t('Transaction ID copied')}
          />
        </>
      }
    >
      <View className='gap-3'>
        <Alert status='warning'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              {t(
                'These coins stay locked until the transaction reaches the chain. Release them only if the dapp will not send the transaction.',
              )}
            </Alert.Description>
          </Alert.Content>
        </Alert>
        <UiButtonPending
          variant='outline'
          isPending={release.isPending}
          pendingLabel={t('Releasing…')}
          onPress={() => void releaseCoins()}
        >
          {t('Release coins')}
        </UiButtonPending>
      </View>
    </TransactionSheetContent>
  )
}
