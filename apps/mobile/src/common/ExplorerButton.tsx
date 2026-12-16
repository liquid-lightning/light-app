import { Button } from 'heroui-native'
import { ExternalLinkIcon } from 'lucide-react-native'

import { openExplorer } from '@/common/open-explorer'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

/** Opens a block explorer page in the in-app browser. */
export function ExplorerButton({ label, url }: { label: string; url: string }) {
  return (
    <Button variant='outline' onPress={() => openExplorer(url)}>
      <Button.Label>{label}</Button.Label>
      <UiLucideIcon as={ExternalLinkIcon} size={16} className='text-foreground' />
    </Button>
  )
}
