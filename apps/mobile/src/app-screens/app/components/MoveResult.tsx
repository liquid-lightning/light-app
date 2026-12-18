import { Button } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { explorerTxUrl } from '@/common/chain-families'
import { CopyCard } from '@/common/CopyCard'
import { ExplorerButton } from '@/common/ExplorerButton'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

type Props = {
  title: string
  description: string
  txid: string
  /** Where Done leaves to. */
  onDone: () => void
}

/**
 * The receipt of a broadcast on-chain move (top-up, withdrawal, channel
 * funding, node send): its transaction (light-app "Broadcast ✓" + txid).
 */
export function MoveResult({ title, description, txid, onDone }: Props) {
  const { t } = useTranslation()
  const { chain } = useLightningRouteChain()
  const explorerUrl = explorerTxUrl(chain, txid)

  return (
    <UiPage isKeyboardAware footer={<Button onPress={onDone}>{t('Done')}</Button>}>
      <View className='gap-1'>
        <UiText variant='headline-small'>{title}</UiText>
        <UiText variant='body-medium' className='text-muted'>
          {description}
        </UiText>
      </View>
      <CopyCard
        label={t('Transaction ID')}
        value={txid}
        copiedMessage={t('Transaction ID copied')}
      />
      {explorerUrl && <ExplorerButton label={t('View on explorer')} url={explorerUrl} />}
    </UiPage>
  )
}
