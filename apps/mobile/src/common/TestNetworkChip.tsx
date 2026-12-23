import { FlaskConicalIcon } from 'lucide-react-native'
import { View } from 'react-native'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

/** The mark of a test network, dashed wherever the app names one: its coins have no value. */
export function TestNetworkChip({ label }: { label: string }) {
  return (
    <View className='border-muted h-7 shrink flex-row items-center gap-1.5 rounded-full border-[1.5px] border-dashed px-2.5'>
      <UiLucideIcon as={FlaskConicalIcon} size={14} className='text-muted' />
      <UiText variant='body-small' className='shrink' numberOfLines={1}>
        {label}
      </UiText>
    </View>
  )
}
