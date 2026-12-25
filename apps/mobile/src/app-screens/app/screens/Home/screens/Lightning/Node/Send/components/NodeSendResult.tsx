import { router, Stack } from 'expo-router'
import { Button } from 'heroui-native'
import { ArrowUpRightIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { TransactionHead } from '@/app-screens/app/screens/Home/components/TransactionHead'
import { explorerTxUrl } from '@/common/chain-families'
import { CopyFactRow } from '@/common/CopyFactRow'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import { ExplorerLink } from '@/common/ExplorerLink'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'

import type { NodeSendMove } from '../node-send'

type Props = {
  asset: LightningDisplayAsset
  native: LightningDisplayAsset
  move: NodeSendMove
  txid: string
}

/** The receipt of a send from the node, laid out as Send's own. */
export function NodeSendResult({ asset, native, move, txid }: Props) {
  const { t } = useTranslation()
  const { chain } = useLightningRouteChain()
  const { format, unitLabel } = useMsatFormat()
  const explorerUrl = explorerTxUrl(chain, txid)

  return (
    <ActionPage
      actions={
        <Button
          size='lg'
          variant='tertiary'
          onPress={() =>
            router.dismissTo({ pathname: '/asset', params: { assetId: asset.assetId } })
          }
        >
          {t('Done')}
        </Button>
      }
    >
      <Stack.Screen options={{ gestureEnabled: false, headerBackVisible: false }} />

      <TransactionHead
        txid={txid}
        icon={ArrowUpRightIcon}
        title={t('Sent')}
        amount={{
          value: format(move.arrives, asset, { bare: true, hideable: false, sign: 'out' }),
          unit: unitLabel(asset),
        }}
        status={{ label: t('Pending'), color: 'warning' }}
        date={t('Waiting for the confirmation')}
      />

      <DetailList>
        <DetailRow label={t('From')} value={t('Your node')} />
        <DetailRow label={t('Network')} value={chain.name} />
        {move.fee !== null && (
          <DetailRow
            label={t('Fee')}
            value={t('≈ {{amount}}', { amount: format(move.fee, native, { hideable: false }) })}
          />
        )}
        <CopyFactRow
          label={t('Transaction ID')}
          value={txid}
          copiedMessage={t('Transaction ID copied')}
        />
      </DetailList>

      {explorerUrl && <ExplorerLink url={explorerUrl} />}
    </ActionPage>
  )
}
