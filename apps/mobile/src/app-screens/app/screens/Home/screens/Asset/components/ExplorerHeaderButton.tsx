import { ExternalLinkIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { openExplorer } from '@/common/open-explorer'
import { UiStackHeaderButton } from '@/ui/UiStackHeaderButton'

/** Opens the asset's explorer page, on the right of the header. */
export function ExplorerHeaderButton({ url }: { url: string }) {
  const { t } = useTranslation()

  return (
    <UiStackHeaderButton
      sfSymbol='arrow.up.right.square'
      icon={ExternalLinkIcon}
      label={t('View asset on explorer')}
      onPress={() => openExplorer(url)}
    />
  )
}
