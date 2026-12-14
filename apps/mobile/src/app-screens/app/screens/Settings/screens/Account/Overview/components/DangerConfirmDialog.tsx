import { Button, Dialog } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import UiButtonPending from '@/ui/UiButton/pending'

type Props = {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  title: string
  description: string
  confirmLabel: string
  /** Replaces the confirm label while the action runs. */
  pendingLabel: string
  isPending: boolean
  onConfirm: () => void
}

/** Asks before a destructive account action and stays open while it runs. */
export function DangerConfirmDialog({
  isOpen,
  onOpenChange,
  title,
  description,
  confirmLabel,
  pendingLabel,
  isPending,
  onConfirm,
}: Props) {
  const { t } = useTranslation()
  const buttonLabel = isPending ? pendingLabel : confirmLabel

  return (
    <Dialog isOpen={isOpen} onOpenChange={open => !isPending && onOpenChange(open)}>
      <Dialog.Portal>
        <Dialog.Overlay />
        <Dialog.Content>
          <View className='gap-5'>
            <View className='gap-1.5'>
              <Dialog.Title>{title}</Dialog.Title>
              <Dialog.Description>{description}</Dialog.Description>
            </View>

            <View className='flex-row justify-end gap-3'>
              <Button variant='ghost' isDisabled={isPending} onPress={() => onOpenChange(false)}>
                {t('Cancel')}
              </Button>
              <UiButtonPending
                variant='danger'
                isPending={isPending}
                isDisabled={isPending}
                onPress={onConfirm}
              >
                {buttonLabel}
              </UiButtonPending>
            </View>
          </View>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  )
}
