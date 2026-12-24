import { TriangleAlertIcon } from 'lucide-react-native'
import { View } from 'react-native'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

/** The one thing to know before going on, inside a sheet. */
export function UiWarningLine({ children }: { children: string }) {
  return (
    <View className='flex-row gap-2.5'>
      <UiLucideIcon as={TriangleAlertIcon} size={18} className='text-warning mt-0.5' />
      <UiText variant='body-medium' className='flex-1'>
        {children}
      </UiText>
    </View>
  )
}
