import { RadioGroup } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useWalletSelection } from '@/api/modules/wallet'
import { GeneratedAvatar } from '@/common/GeneratedAvatar'
import type { TranslationKey } from '@/core/localization/resources'
import { AVATAR_STYLES, type AvatarStyle, avatarStyleStore } from '@/store/modules/avatar-style'
import { cn } from '@/theme/utils'
import UiBottomSheetControlled from '@/ui/UiBottomSheet/controlled'
import UiListGroupValueItem from '@/ui/UiListGroup/value-item'
import { UiText } from '@/ui/UiText'

// Source keys, not translated strings: translating at module scope would freeze the copy at
// whatever locale was active on first import.
const STYLE_LABELS = {
  constellation: 'Constellation',
  glass: 'Glass',
  identicon: 'Identicon',
  initials: 'Initials',
  marbles: 'Marbles',
  rings: 'Rings',
  'shape-grid': 'Shape Grid',
  shapes: 'Shapes',
  squircles: 'Squircles',
  stripes: 'Stripes',
  triangles: 'Triangles',
  waves: 'Waves',
  weave: 'Weave',
} as const satisfies Record<AvatarStyle, TranslationKey>

/** How the pictures of accounts, dapps and assets are drawn, each style shown on the current account. */
export function AvatarStyleMenuItem() {
  const { t } = useTranslation()
  const { accountGroup } = useWalletSelection()
  const current = avatarStyleStore.useStore(state => state.style)
  const setStyle = avatarStyleStore.useStore(state => state.setStyle)
  const [isOpen, setIsOpen] = useState(false)
  const title = t('Avatar style')

  return (
    <>
      <UiListGroupValueItem
        title={title}
        value={t(STYLE_LABELS[current])}
        onPress={() => setIsOpen(true)}
      />
      <UiBottomSheetControlled isOpen={isOpen} onOpenChange={setIsOpen} title={title}>
        <RadioGroup
          accessibilityLabel={title}
          value={current}
          className='flex-row flex-wrap gap-x-0 gap-y-4'
          onValueChange={value => {
            const style = AVATAR_STYLES.find(candidate => candidate === value)

            if (style) setStyle(style)
            setIsOpen(false)
          }}
        >
          {AVATAR_STYLES.map(style => (
            <RadioGroup.Item
              key={style}
              value={style}
              accessibilityLabel={t(STYLE_LABELS[style])}
              className='w-1/4 flex-col justify-start gap-1.5'
            >
              {({ isSelected }) => (
                <>
                  <View
                    className={cn(
                      'rounded-full border-2 border-transparent p-0.5',
                      isSelected && 'border-accent',
                    )}
                  >
                    <GeneratedAvatar
                      seed={accountGroup.id}
                      name={accountGroup.name}
                      size={56}
                      avatarStyle={style}
                    />
                  </View>
                  <UiText
                    variant='body-small'
                    className={cn('text-muted', isSelected && 'text-foreground')}
                    numberOfLines={1}
                  >
                    {t(STYLE_LABELS[style])}
                  </UiText>
                </>
              )}
            </RadioGroup.Item>
          ))}
        </RadioGroup>
      </UiBottomSheetControlled>
    </>
  )
}
