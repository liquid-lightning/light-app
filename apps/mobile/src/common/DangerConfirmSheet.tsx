import { BottomSheet, Button } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import UiBottomSheetControlled from '@/ui/UiBottomSheet/controlled'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiWarningLine } from '@/ui/UiWarningLine'

type Props = {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  title: string
  description: string
  /** What else the action costs, such as money it leaves behind. */
  warning?: string
  confirmLabel: string
  /** The way out; "Cancel" unless set. */
  cancelLabel?: string
  /** Replaces the confirm label while the action runs. */
  pendingLabel?: string
  /** The action runs in the sheet, which stays open meanwhile. */
  isPending?: boolean
  onConfirm: () => void
}

/** Asks before a destructive action and stays open while it runs. */
export function DangerConfirmSheet({
  isOpen,
  onOpenChange,
  title,
  description,
  warning,
  confirmLabel,
  cancelLabel,
  pendingLabel,
  isPending = false,
  onConfirm,
}: Props) {
  const { t } = useTranslation()

  return (
    <UiBottomSheetControlled
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={title}
      isBusy={isPending}
    >
      <BottomSheet.Description className='text-muted'>{description}</BottomSheet.Description>
      {warning !== undefined && <UiWarningLine>{warning}</UiWarningLine>}
      <View className='flex-row gap-3'>
        <Button
          variant='tertiary'
          className='flex-1'
          isDisabled={isPending}
          onPress={() => onOpenChange(false)}
        >
          {cancelLabel ?? t('Cancel')}
        </Button>
        <UiButtonPending
          variant='danger'
          className='flex-1'
          isPending={isPending}
          pendingLabel={pendingLabel}
          onPress={onConfirm}
        >
          {confirmLabel}
        </UiButtonPending>
      </View>
    </UiBottomSheetControlled>
  )
}
