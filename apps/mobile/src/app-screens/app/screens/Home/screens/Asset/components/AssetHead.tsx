import type { Holding } from '@repo/wallet-core'
import { Button } from 'heroui-native'
import { CopyIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { SharedAssetIcon } from '@/app-screens/app/screens/Home/components/SharedAssetIcon'
import { shownAssetId } from '@/common/chain-families'
import { useCopyToClipboard } from '@/common/use-copy-to-clipboard'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

const ICON_SIZE = 48

type Props = {
  /** The network the asset is on, with the account. */
  scopedChain: ScopedChain
  holding: Holding
}

/**
 * The asset's identity: its icon and its name, with a button that copies its ID (where its
 * family has one to show). The symbol is the page's title; the network, a chip under the name.
 */
export function AssetHead({ scopedChain, holding }: Props) {
  const { t } = useTranslation()
  const copy = useCopyToClipboard()
  const assetIdText = shownAssetId(scopedChain.chain, holding.assetId)

  return (
    <View className='flex-row items-center gap-3'>
      <SharedAssetIcon assetId={holding.assetId} size={ICON_SIZE} />
      <UiText variant='title-large' className='shrink' numberOfLines={1}>
        {holding.name}
      </UiText>
      {assetIdText !== null && (
        <Button
          variant='tertiary'
          size='sm'
          isIconOnly
          accessibilityLabel={t('Copy asset ID')}
          onPress={() => void copy(assetIdText, t('Asset ID copied'))}
        >
          <UiLucideIcon as={CopyIcon} size={16} className='text-foreground' />
        </Button>
      )}
    </View>
  )
}
