import { ExternalLinkIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { openExplorer } from '@/common/open-explorer'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiLinkButtonMuted from '@/ui/UiLinkButton/muted'

/** The quiet way from a transaction to its page in the block explorer, under its facts. */
export function ExplorerLink({ url }: { url: string }) {
  const { t } = useTranslation()

  return (
    <UiLinkButtonMuted
      className='self-center'
      leading={<UiLucideIcon as={ExternalLinkIcon} size={16} className='text-muted' />}
      onPress={() => openExplorer(url)}
    >
      {t('View on explorer')}
    </UiLinkButtonMuted>
  )
}
