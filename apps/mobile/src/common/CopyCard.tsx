import * as Clipboard from 'expo-clipboard'
import { ListGroup } from 'heroui-native'
import { CopyIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { emitter } from '@/core'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiText } from '@/ui/UiText'

type Props = {
  label: string
  value: string
  /** Shown once copied. */
  copiedMessage: string
  note?: string
}

/** An identifier the user may need elsewhere; pressing it copies it. */
export function CopyCard({ label, value, copiedMessage, note }: Props) {
  const { t } = useTranslation()

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(value)

      void emitter.emit('success', { message: copiedMessage })
    } catch {
      void emitter.emit('error', { message: t("Couldn't copy to the clipboard.") })
    }
  }

  return (
    <View className='gap-1'>
      <ListGroup>
        <UiListGroupPressableItem onPress={() => void copy()} accessibilityHint={t('Copy')}>
          <ListGroup.ItemContent>
            <ListGroup.ItemDescription>{label}</ListGroup.ItemDescription>
            <ListGroup.ItemTitle selectable>{value}</ListGroup.ItemTitle>
          </ListGroup.ItemContent>
          <ListGroup.ItemSuffix>
            <UiLucideIcon as={CopyIcon} size={18} className='text-muted' />
          </ListGroup.ItemSuffix>
        </UiListGroupPressableItem>
      </ListGroup>
      {note !== undefined && (
        <UiText variant='caption2' className='text-muted px-1'>
          {note}
        </UiText>
      )}
    </View>
  )
}
