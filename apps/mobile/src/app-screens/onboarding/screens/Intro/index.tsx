import { Link } from 'expo-router'
import { Button } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import {
  ACTION_TRANSITION,
  ACTION_TRANSITION_TAG,
} from '@/app-screens/onboarding/shared-transition'
import UiButtonForeground from '@/ui/UiButton/foreground'
import { UiText } from '@/ui/UiText'

import { BoltLight } from './components/BoltLight'

// A proper noun: the app's name reads the same in every locale.
const APP_NAME = 'Liqht App'

// Keeps the Import label readable where it crosses the brightest part of the light.
const LABEL_ON_LIGHT = {
  textShadowColor: 'rgba(4, 4, 5, 0.9)',
  textShadowRadius: 12,
  textShadowOffset: { width: 0, height: 1 },
}

export default function Intro() {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()

  return (
    <View className='bg-background flex-1'>
      <BoltLight style={StyleSheet.absoluteFill} />

      <View
        style={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }}
        className='flex-1 px-6'
      >
        <UiText className='font-display-semibold text-[13px] leading-4 tracking-[4px] uppercase'>
          {APP_NAME}
        </UiText>
        <UiText
          role='heading'
          className='font-display mt-14 max-w-75 text-[28px] leading-[34px] tracking-[-0.7px]'
        >
          {t('A full core Lightning node in your pocket.')}
        </UiText>

        <View className='mt-auto gap-1.5'>
          <Link href='/onboarding/create' asChild>
            <UiButtonForeground
              size='lg'
              sharedTransitionTag={ACTION_TRANSITION_TAG}
              sharedTransitionStyle={ACTION_TRANSITION}
            >
              {t('Create wallet')}
            </UiButtonForeground>
          </Link>
          <Link href='/onboarding/import' asChild>
            <Button size='lg' variant='ghost'>
              <Button.Label style={LABEL_ON_LIGHT}>{t('Import wallet')}</Button.Label>
            </Button>
          </Link>
        </View>
      </View>
    </View>
  )
}
