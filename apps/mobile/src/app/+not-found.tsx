import { Link, Stack } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

export default function NotFoundScreen() {
  const { t } = useTranslation()

  return (
    <>
      <Stack.Screen options={{ title: t('Not Found') }} />
      <View className='bg-background flex-1 items-center justify-center gap-4 p-6'>
        <UiText variant='headline-small' className='text-foreground text-center'>
          {t('This screen doesn’t exist.')}
        </UiText>
        <Link href='/'>
          <UiText variant='body-small' className='text-accent'>
            {t('Go to home screen')}
          </UiText>
        </Link>
      </View>
    </>
  )
}
