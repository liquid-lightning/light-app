import { Button, Dialog } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

type Props = {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** The user checked Activity and pays the request again. */
  onConfirm: () => void
}

/** Confirms paying a BOLT12 request again while an earlier payment of it may have gone through. */
export function PayAgainDialog({ isOpen, onOpenChange, onConfirm }: Props) {
  const { t } = useTranslation()

  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay />
        <Dialog.Content>
          <View className='gap-5'>
            <View className='gap-1.5'>
              <Dialog.Title>{t('Pay again?')}</Dialog.Title>
              <Dialog.Description>
                {t(
                  'The earlier payment of this request may have gone through, and paying again may pay it twice. Check Activity first.',
                )}
              </Dialog.Description>
            </View>

            <View className='flex-row justify-end gap-3'>
              <Button variant='ghost' onPress={() => onOpenChange(false)}>
                {t('Back')}
              </Button>
              <Button variant='danger' onPress={onConfirm}>
                {t('Pay again')}
              </Button>
            </View>
          </View>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  )
}
