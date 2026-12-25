import type { LightningNodeHistoryEntry } from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ActivityRow } from '@/app-screens/app/components/ActivityRow'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { NodeTransactionSheet } from '@/app-screens/app/components/NodeTransactionSheet'
import {
  nodeTransactionIconOf,
  useNodeTransactionTitle,
} from '@/app-screens/app/hooks/use-node-transaction-title'
import { useSignedMsat } from '@/app-screens/app/hooks/use-signed-msat'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { useActivityDates } from '@/common/use-activity-dates'

/**
 * A transaction of the node's own wallets, told as an activity row: which way it went, when and
 * how much. Pressing it opens its details in a sheet.
 */
export function NodeHistoryRow({ entry }: { entry: LightningNodeHistoryEntry }) {
  const { t } = useTranslation()
  const lightningChain = useLightningRouteChain()
  const { assetOf } = useLightningAssets(lightningChain.scope)
  const signed = useSignedMsat()
  const titleOf = useNodeTransactionTitle()
  const dates = useActivityDates()
  const [isOpen, setIsOpen] = useState(false)
  const { transaction, kind, lines, at } = entry
  const [main, ...others] = lines
  const isPending = transaction.blockHeight === null

  return (
    <>
      <ActivityRow
        icon={nodeTransactionIconOf(entry)}
        title={titleOf({
          kind,
          amount: main?.amount ?? '0',
          symbol: main ? assetOf(main.assetId).symbol : '',
        })}
        description={isPending ? t('In mempool') : dates.time(at)}
        amount={main && signed(main, assetOf(main.assetId))}
        // What else the same transaction moved, such as the coin that paid for it.
        amountCaption={
          others.length > 0
            ? others.map(line => signed(line, assetOf(line.assetId))).join(' · ')
            : undefined
        }
        badge={
          isPending && (
            <Chip size='sm' variant='soft' color='warning'>
              {t('Pending')}
            </Chip>
          )
        }
        onPress={() => setIsOpen(true)}
      />
      <NodeTransactionSheet
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        scopedChain={lightningChain}
        txid={transaction.txid}
      />
    </>
  )
}
