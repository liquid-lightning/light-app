import { ModalBottomSheet } from '@swmansion/react-native-bottom-sheet'
import { MoonIcon, PaletteIcon, SmartphoneIcon, SunIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Uniwind, useUniwind } from 'uniwind'

import { SettingsMenuItem } from '@/app-screens/app/screens/Settings/components/SettingsMenuItem'
import type { TranslationKey } from '@/core/localization/resources'
import { cn } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

// `title` holds the source key, not a translated string: this constant is
// evaluated once at module scope, so translating here would freeze the copy at
// whatever locale was active on first import.
const THEME_OPTIONS: {
  title: TranslationKey
  value: 'light' | 'dark' | 'system'
  icon: typeof SunIcon
  // Theme tokens, so the tints follow the active theme.
  iconBoxClassName: string
  iconClassName: string
}[] = [
  {
    title: 'Light',
    value: 'light',
    icon: SunIcon,
    iconBoxClassName: 'bg-warning-soft',
    iconClassName: 'text-warning',
  },
  {
    title: 'Dark',
    value: 'dark',
    icon: MoonIcon,
    iconBoxClassName: 'bg-accent-soft',
    iconClassName: 'text-accent',
  },
  {
    title: 'System',
    value: 'system',
    icon: SmartphoneIcon,
    iconBoxClassName: 'bg-default',
    iconClassName: 'text-muted',
  },
]

export function ThemeMenuItem() {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  // 0: closed, 1: open at the content's height.
  const [sheetIndex, setSheetIndex] = useState(0)

  const { theme, hasAdaptiveThemes } = useUniwind()
  const activeTheme = hasAdaptiveThemes ? 'system' : theme

  const currentTheme = THEME_OPTIONS.find(t => t.value === activeTheme) || THEME_OPTIONS[0]

  return (
    <>
      <SettingsMenuItem
        icon={PaletteIcon}
        iconTone='accent'
        title={t('Appearance')}
        subtitle={t(currentTheme.title)}
        onPress={() => setSheetIndex(1)}
      />

      {/* @swmansion/react-native-bottom-sheet; the other Settings sheets use
          gorhom (via heroui-native) and @expo/ui, to compare their behavior. */}
      <ModalBottomSheet
        index={sheetIndex}
        onIndexChange={setSheetIndex}
        onCloseRequest={() => setSheetIndex(0)}
        // A card floating above the home indicator, like the detached sheets.
        detents={[0, { value: 'content', insets: { left: 16, right: 16, bottom: insets.bottom } }]}
        scrimColor='rgba(0, 0, 0, 0.2)'
        scrimAccessibilityLabel={t('Close')}
        surface={<View className='bg-overlay' style={StyleSheet.absoluteFill} />}
        surfaceStyle={{ borderRadius: 32, borderCurve: 'continuous' }}
      >
        <View className='p-5'>
          <UiText variant='title-medium' className='text-foreground mb-4 text-center'>
            {t('Choose Theme')}
          </UiText>

          <View className={cn('flex flex-row justify-center gap-3')}>
            {THEME_OPTIONS.map(({ value, title, icon: Icon, iconBoxClassName, iconClassName }) => {
              const isActive = activeTheme === value

              return (
                <TouchableOpacity
                  key={value}
                  className={cn(
                    'flex flex-1 items-center gap-3 rounded-2xl border-2 p-4',
                    isActive ? 'border-accent bg-accent/10' : 'border-foreground/10 bg-surface',
                  )}
                  onPress={() => Uniwind.setTheme(value)}
                  activeOpacity={0.7}
                >
                  <View
                    className={cn(
                      'size-10 items-center justify-center rounded-full',
                      iconBoxClassName,
                    )}
                  >
                    <UiLucideIcon as={Icon} size={20} className={iconClassName} />
                  </View>
                  <UiText
                    variant='label-medium'
                    className={cn(
                      'text-center font-semibold',
                      isActive ? 'text-accent' : 'text-foreground',
                    )}
                  >
                    {t(title)}
                  </UiText>
                </TouchableOpacity>
              )
            })}
          </View>
        </View>
      </ModalBottomSheet>
    </>
  )
}
