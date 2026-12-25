import { Button } from 'heroui-native'
import { CopyIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { SharedAssetIcon } from '@/app-screens/app/screens/Home/components/SharedAssetIcon'
import type { HeldPlace, Token } from '@/app-screens/app/screens/Home/tokens'
import { shownAssetId } from '@/common/chain-families'
import { useCopyToClipboard } from '@/common/use-copy-to-clipboard'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

const ICON_SIZE = 48

type Props = {
  token: Token
  /** Its one network; null with several, each of which has an ID of its own. */
  place: HeldPlace | null
}

/**
 * The asset's identity: its icon and its name, with a button that copies its ID (where its
 * family has one to show, and it has one). The symbol is the page's title.
 */
export function AssetHead({ token, place }: Props) {
  const { t } = useTranslation()
  const copy = useCopyToClipboard()
  const assetIdText = place && shownAssetId(place.scopedChain.chain, place.assetId)

  return (
    <View className='flex-row items-center gap-3'>
      <SharedAssetIcon assetId={token.lead.assetId} size={ICON_SIZE} />
      <UiText variant='title-large' className='shrink' numberOfLines={1}>
        {token.name}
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
