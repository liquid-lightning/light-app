import { Link } from 'expo-router'
import { Button } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useAppPaddings } from '@/theme/utils'
import { UiText } from '@/ui/UiText'

// A proper noun: the brand reads the same in every locale.
const BRAND_NAME = 'Lightspear'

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
      <View className='my-auto items-center gap-3'>
        <UiText variant='display-small' className='text-center'>
          {BRAND_NAME}
        </UiText>
        <UiText variant='body-large' className='text-muted max-w-80 text-center'>
          {t('The go-to Simplicity wallet for Liquid (and soon Bitcoin).')}
        </UiText>
      </View>

      <View className='gap-3 pb-2'>
        <Link href='/onboarding/create' asChild>
          <Button size='lg'>{t('Create wallet')}</Button>
        </Link>
        <Link href='/onboarding/import' asChild>
          <Button size='lg' variant='outline'>
            {t('Import wallet')}
          </Button>
        </Link>
      </View>
    </View>
  )
}
