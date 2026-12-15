import { type HeldTransaction, hostOf } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Alert, Chip } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletMutations } from '@/api/modules/wallet'
import {
  SheetCopyCard,
  SheetDetailRow,
  TransactionSheetContent,
} from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { useActionLabel } from '@/app-screens/app/screens/Home/hooks/use-action-label'
import { useActivityAmounts } from '@/app-screens/app/screens/Home/hooks/use-activity-amounts'
import { emitter } from '@/core'
import { formatDateDiff } from '@/helpers/formatters'
import UiButtonPending from '@/ui/UiButton/pending'

type Props = {
  held: HeldTransaction
  /** Called once the coins are released and the transaction is gone. */
  onReleased: () => void
}

/** A held transaction's details, with the release of its locked coins. */
export function HeldSheetContent({ held, onReleased }: Props) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const amounts = useActivityAmounts()
  const actionLabel = useActionLabel()
  const release = useMutation(walletMutations.releaseHeldTransaction())

  const [holding] = held.holding
  const unlistedAssetIds = [
    ...new Set(held.holding.map(entry => entry.rawAssetId).filter(id => !amounts.isListed(id))),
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
      headline={holding ? amounts.formatAmount(holding.amountSats, holding.rawAssetId, false) : ''}
      rows={
        <>
          <SheetDetailRow label={t('Dapp')} value={hostOf(held.origin) ?? held.origin} />
          <SheetDetailRow label={t('Action')} value={actionLabel(held.action)} />
          <SheetDetailRow label={t('Status')}>
            <Chip size='sm' color='warning'>
              {t('Signed, not sent')}
            </Chip>
          </SheetDetailRow>
          <SheetDetailRow label={t('Signed')} value={formatDateDiff(new Date(held.at))} />
          {held.holding.map(entry => (
            <SheetDetailRow
              key={entry.rawAssetId}
              label={t('Locked')}
              value={amounts.formatAmount(entry.amountSats, entry.rawAssetId, false)}
            />
          ))}
        </>
      }
      copies={
        <>
          {unlistedAssetIds.map(rawAssetId => (
            <SheetCopyCard
              key={rawAssetId}
              label={t('Asset ID')}
              value={rawAssetId}
              copiedMessage={t('Asset ID copied')}
              note={t('No verified registry entry. The amount is in raw units.')}
            />
          ))}
          <SheetCopyCard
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
          isDisabled={release.isPending}
          onPress={() => void releaseCoins()}
        >
          {release.isPending ? t('Releasing…') : t('Release coins')}
        </UiButtonPending>
      </View>
    </TransactionSheetContent>
  )
}
