import { liquidExplorerTxUrl } from '@repo/wallet-core'
import { Button } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import {
  SheetCopyCard,
  SheetExplorerButton,
} from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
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
  const { chain } = useHome()
  const explorerUrl = liquidExplorerTxUrl(chain, txid)

  return (
    <PageFrame footer={<Button onPress={onDone}>{t('Done')}</Button>}>
      <View className='gap-1'>
        <UiText variant='headline-small'>{title}</UiText>
        <UiText variant='body-medium' className='text-muted'>
          {description}
        </UiText>
      </View>
      <SheetCopyCard
        label={t('Transaction ID')}
        value={txid}
        copiedMessage={t('Transaction ID copied')}
      />
      {explorerUrl && <SheetExplorerButton label={t('View on explorer')} url={explorerUrl} />}
    </PageFrame>
  )
}
