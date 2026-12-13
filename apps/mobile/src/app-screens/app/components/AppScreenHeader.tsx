import type { ViewProps } from 'react-native'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

type Props = {
  title: string
} & ViewProps

export default function AppScreenHeader({ title, ...rest }: Props) {
  return (
    <View {...rest}>
      <UiText className='typography-h5 text-foreground'>{title}</UiText>
    </View>
  )
}
