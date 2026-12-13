import { useRouter } from 'expo-router'
import { Button } from 'heroui-native'
import { RocketIcon, ShieldCheckIcon, SparklesIcon, ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useAppPaddings } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

type FeatureItemProps = {
  icon: typeof SparklesIcon
  title: string
  description: string
}

function FeatureItem({ icon, title, description }: FeatureItemProps) {
  return (
    <View className='flex-row items-start gap-3'>
      <View className='bg-accent/10 rounded-xl p-2.5'>
        <UiLucideIcon as={icon} className='text-accent' size={18} />
      </View>
      <View className='flex-1 gap-0.5'>
        <UiText variant='label-medium' className='text-foreground'>
          {title}
        </UiText>
        <UiText variant='body-small' className='text-muted'>
          {description}
        </UiText>
      </View>
    </View>
  )
}

export default function Intro() {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()
  const router = useRouter()

  return (
    <View
      className='bg-background flex flex-1'
      style={{
        paddingBottom: insets.bottom,
        paddingLeft: appPaddings.left,
        paddingRight: appPaddings.right,
      }}
    >
      {/* Hero Section */}
      <View className='mt-16 items-center'>
        <View className='bg-accent/10 mb-8 rounded-3xl p-6'>
          <UiLucideIcon as={RocketIcon} className='text-accent' size={48} />
        </View>

        <UiText variant='display-small' className='text-foreground mb-3 text-center'>
          {t('Welcome')}
        </UiText>

        <UiText variant='body-large' className='text-muted max-w-72 text-center'>
          {t('Your new app is ready. Build something amazing.')}
        </UiText>
      </View>

      {/* Features Section */}
      <View className='bg-surface mt-12 gap-5 rounded-3xl p-5'>
        <FeatureItem
          icon={ZapIcon}
          title={t('Lightning Fast')}
          description={t('Optimized performance out of the box')}
        />

        <FeatureItem
          icon={ShieldCheckIcon}
          title={t('Secure by Default')}
          description={t('Built-in authentication and encryption')}
        />

        <FeatureItem
          icon={SparklesIcon}
          title={t('Beautiful UI')}
          description={t('Modern design system ready to customize')}
        />
      </View>

      {/* Bottom Section */}
      <View className='mt-auto pb-2'>
        <Button className='w-auto self-center' onPress={() => router.navigate('/auth/sign-up')}>
          {t('Get Started')}
        </Button>
      </View>
    </View>
  )
}
