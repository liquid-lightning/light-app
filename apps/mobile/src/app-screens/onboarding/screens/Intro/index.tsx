import { Link } from 'expo-router'
import { Button } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useAppPaddings } from '@/theme/utils'
import { UiText } from '@/ui/UiText'

// A proper noun: the app's name reads the same in every locale.
const APP_NAME = 'Liqht App'

export default function Intro() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()

  return (
    <View
      style={{
        paddingTop: appPaddings.top,
        paddingBottom: appPaddings.bottom,
        paddingLeft: appPaddings.left,
        paddingRight: appPaddings.right,
      }}
      className='bg-background flex-1'
    >
      <View className='flex-1' />

      <View className='gap-2'>
        <UiText variant='display-large'>{APP_NAME}</UiText>
        <UiText variant='title-large' className='text-muted'>
          {t('A full core Lightning node in your pocket.')}
        </UiText>
      </View>

      <View className='flex-row gap-2 pt-8 pb-22'>
        <Link href='/onboarding/import' asChild>
          <Button size='sm' variant='outline'>
            {t('Import wallet')}
          </Button>
        </Link>
        <Link href='/onboarding/create' asChild>
          <Button size='sm'>{t('Create wallet')}</Button>
        </Link>
      </View>
    </View>
  )
}
