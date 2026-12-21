import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

type Props = {
  title: string
  hint: string
}

/** A local auth step's title and hint, in the onboarding headline type. */
export function AuthHeader({ title, hint }: Props) {
  return (
    <View className='gap-2.5'>
      <UiText role='heading' className='font-display text-[28px] leading-[34px] tracking-[-0.7px]'>
        {title}
      </UiText>
      <UiText variant='body-medium' className='text-muted'>
        {hint}
      </UiText>
    </View>
  )
}
