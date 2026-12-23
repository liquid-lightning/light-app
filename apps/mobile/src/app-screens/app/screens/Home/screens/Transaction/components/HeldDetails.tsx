import { type AssetId, type HeldTransaction, hostOf } from '@repo/wallet-core'
import { Alert, ListGroup } from 'heroui-native'
import { LockIcon, LockOpenIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ScopedChain } from '@/api/modules/wallet'
import { TransactionHead } from '@/app-screens/app/screens/Home/components/TransactionHead'
import { useActionLabel } from '@/app-screens/app/screens/Home/hooks/use-action-label'
import { useActivityAmounts } from '@/app-screens/app/screens/Home/hooks/use-activity-amounts'
import { CopyCard } from '@/common/CopyCard'
import { CopyFactRow } from '@/common/CopyFactRow'
import { DangerConfirmDialog } from '@/common/DangerConfirmDialog'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import { useActivityDates } from '@/common/use-activity-dates'
import { assetReference } from '@/helpers/caip'
import UiListGroupPressableItemDanger from '@/ui/UiListGroup/pressable-item-danger'
import { UiPage } from '@/ui/UiPage'

type Props = {
  held: HeldTransaction
  /** The network the transaction is on, with the account. */
  scopedChain: ScopedChain
  /** The asset the page was opened from; the head shows its locked amount. */
  assetId: AssetId
  /** The release of the locked coins runs; the confirmation stays open meanwhile. */
  isReleasing: boolean
  /** Releases the locked coins, once confirmed; the page leaves once it is done. */
  onRelease: () => void
}

/**
 * A transaction a dapp signed and did not send: what it locks, why, and the release of the
 * coins after a confirmation that states what it does. Never on chain, so no explorer.
 */
export function HeldDetails({ held, scopedChain, assetId, isReleasing, onRelease }: Props) {
  const { t } = useTranslation()
  const amounts = useActivityAmounts(scopedChain.scope)
  const dates = useActivityDates()
  const actionLabel = useActionLabel()
  const [isConfirming, setIsConfirming] = useState(false)

  const shown = held.holding.find(entry => entry.assetId === assetId) ?? held.holding[0]
  const otherHoldings = held.holding.filter(entry => entry !== shown)
  const action = actionLabel(held.action)
  const host = hostOf(held.origin)
  const unlistedAssetIds = [
    ...new Set(held.holding.map(entry => entry.assetId).filter(id => !amounts.isListed(id))),
  ]

  return (
    <UiPage>
      <TransactionHead
        txid={held.txid}
        icon={LockIcon}
        title={
          host === null
            ? t('{{action}} · a dapp', { action })
            : t('{{action}} · {{host}}', { action, host })
        }
        amount={
          // What it locks, neither gained nor spent yet: no sign, as in its row.
          shown ? amounts.amountParts(shown.amount, shown.assetId, false) : { value: '0', unit: '' }
        }
        status={{ label: t('Signed, not sent'), color: 'warning' }}
        date={dates.date(held.at)}
      />

      <DetailList>
        <DetailRow label={t('Dapp')} value={held.origin} />
        <DetailRow label={t('Network')} value={scopedChain.chain.name} />
        {otherHoldings.map(entry => (
          <DetailRow
            key={entry.assetId}
            label={t('Locked')}
            value={amounts.formatAmount(entry.amount, entry.assetId, false)}
          />
        ))}
        <CopyFactRow
          label={t('Transaction ID')}
          value={held.txid}
          copiedMessage={t('Transaction ID copied')}
        />
      </DetailList>

      {unlistedAssetIds.map(unlistedAssetId => (
        <CopyCard
          key={unlistedAssetId}
          label={t('Asset ID')}
          value={assetReference(unlistedAssetId)}
          copiedMessage={t('Asset ID copied')}
          note={t('No verified registry entry. The amount is in raw units.')}
        />
      ))}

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

      <ListGroup>
        <UiListGroupPressableItemDanger
          icon={LockOpenIcon}
          title={t('Release coins')}
          onPress={() => setIsConfirming(true)}
        />
      </ListGroup>

      <DangerConfirmDialog
        isOpen={isConfirming}
        onOpenChange={setIsConfirming}
        title={t('Release the coins?')}
        description={t(
          'They become yours to spend again. If the dapp sends this transaction anyway, it may still go through, or fail once the coins are spent.',
        )}
        confirmLabel={t('Release coins')}
        pendingLabel={t('Releasing…')}
        isPending={isReleasing}
        onConfirm={onRelease}
      />
    </UiPage>
  )
}
