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
  /** The way out; "Cancel" unless set. */
  cancelLabel?: string
  /** Replaces the confirm label while the action runs. */
  pendingLabel?: string
  /** The action runs in the dialog, which stays open meanwhile. */
  isPending?: boolean
  onConfirm: () => void
}

/** Asks before a destructive action and stays open while it runs. */
export function DangerConfirmDialog({
  isOpen,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  pendingLabel,
  isPending = false,
  onConfirm,
}: Props) {
  const { t } = useTranslation()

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
                {cancelLabel ?? t('Cancel')}
              </Button>
              <UiButtonPending
                variant='danger'
                isPending={isPending}
                pendingLabel={pendingLabel}
                onPress={onConfirm}
              >
                {confirmLabel}
              </UiButtonPending>
            </View>
          </View>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  )
}
