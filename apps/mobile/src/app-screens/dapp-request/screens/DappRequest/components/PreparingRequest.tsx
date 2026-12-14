import { Spinner } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import Animated, { FadeIn } from 'react-native-reanimated'

import { UiText } from '@/ui/UiText'

// A request usually prepares within a second; the label shows only for a slow one.
const LABEL_DELAY_MS = 1000

/** The wallet reads what the request needs before it can show it. */
export function PreparingRequest() {
  const { t } = useTranslation()

  return (
    <View className='bg-background flex-1 items-center justify-center gap-4'>
      <Spinner size='lg' accessibilityLabel={t('Preparing the request…')} />
      <Animated.View entering={FadeIn.delay(LABEL_DELAY_MS)}>
        <UiText variant='body-medium' className='text-muted'>
          {t('Preparing the request…')}
        </UiText>
      </Animated.View>
    </View>
  )
}
