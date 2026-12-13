import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import AppContainer from '@/app-screens/app/components/AppContainer'
import { EffectCard } from '@/app-screens/app/screens/Effects/components/EffectCard'
import { EFFECTS } from '@/app-screens/app/screens/Effects/registry'
import { useAppPaddings, useBottomBarOffset } from '@/theme/utils'
import { UiText } from '@/ui/UiText'

export default function EffectsListScreen() {
  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()
  const bottomBarOffset = useBottomBarOffset()

  return (
    <AppContainer>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 16,
          paddingBottom: bottomBarOffset + 32,
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
          gap: 12,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View className='mb-3 gap-2'>
          <UiText variant='headline-small' className='text-foreground'>
            Effects
          </UiText>
          <UiText variant='body-medium' className='text-muted'>
            Shaders written in TypeScript and compiled to WGSL at build time, Skia drawings, and
            three.js — alone, layered, or sharing textures with Skia.
          </UiText>
        </View>

        {EFFECTS.map(effect => (
          <EffectCard key={effect.id} effect={effect} />
        ))}
      </ScrollView>
    </AppContainer>
  )
}
