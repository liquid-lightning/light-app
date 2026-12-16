import { Button } from 'heroui-native'
import { EyeIcon, EyeOffIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

/** The toggle hiding every amount on Home. */
export function HiddenAmountsToggle() {
  const { t } = useTranslation()
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const toggle = hiddenAmountsStore.useStore(state => state.toggle)

  return (
    <Button
      variant='ghost'
      size='sm'
      isIconOnly
      onPress={toggle}
      accessibilityLabel={isHidden ? t('Show balances') : t('Hide balances')}
      accessibilityState={{ selected: isHidden }}
    >
      <UiLucideIcon as={isHidden ? EyeOffIcon : EyeIcon} size={16} className='text-muted' />
    </Button>
  )
}
