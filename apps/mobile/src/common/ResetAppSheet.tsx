import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import {
  BottomSheet,
  type BottomSheetRef,
  Input,
  type InputRef,
  Label,
  TextField,
} from 'heroui-native'
import { type RefObject, useRef } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { walletMutations } from '@/api/modules/wallet'
import { emitter } from '@/core'
import UiBottomSheetTitle from '@/ui/UiBottomSheet/title'
import UiButtonPending from '@/ui/UiButton/pending'

// Typed by the user, never translated: the confirmation is the same word in
// every locale, and case matters.
const CONFIRMATION_WORD = 'RESET'

const formSchema = z.object({
  confirmation: z.string().refine(value => value.trim() === CONFIRMATION_WORD),
})

type Props = {
  /** Setting it mounts the sheet, which presents itself; it closes itself and reports it. */
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/**
 * Erases every wallet and local auth from this phone after a typed
 * confirmation, in a sheet: a swipe down is the way back. A successful reset
 * needs no navigation: without a vault the root guard returns to onboarding.
 */
export default function ResetAppSheet({ isOpen, onOpenChange }: Props) {
  const { t } = useTranslation()
  const sheetRef = useRef<BottomSheetRef>(null)
  const inputRef = useRef<InputRef>(null)
  const resetWallet = useMutation(walletMutations.resetWallet())

  // Each opening mounts the sheet with its form, so the typed confirmation starts empty; the
  // sheet presents itself once the form is in it (it sizes to its content). It closes only from
  // inside (a swipe, or the reset done), and `onDidDismiss` reports it.
  if (!isOpen) return null

  return (
    <BottomSheet
      ref={sheetRef}
      initialDetentIndex={0}
      // A reset under way is not abandoned halfway by a swipe.
      dismissible={!resetWallet.isPending}
      onDidPresent={() => inputRef.current?.focus()}
      onDidDismiss={() => onOpenChange(false)}
    >
      <BottomSheet.Content>
        <BottomSheet.Body>
          <ResetAppForm
            inputRef={inputRef}
            isPending={resetWallet.isPending}
            onConfirm={async () => {
              try {
                await resetWallet.mutateAsync()
              } catch {
                // The mutation cache records the failure; this sheet only tells the user.
                void emitter.emit('error', { message: t("Couldn't reset the app. Try again.") })
                return
              }

              // Without a vault the root guard may already have taken this
              // screen, and the sheet with it: then there is nothing to close.
              sheetRef.current?.dismiss().catch(() => {})
            }}
          />
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  )
}

function ResetAppForm({
  inputRef,
  isPending,
  onConfirm,
}: {
  inputRef: RefObject<InputRef | null>
  isPending: boolean
  onConfirm: () => Promise<void>
}) {
  const { t } = useTranslation()

  const {
    control,
    handleSubmit,
    formState: { isValid, isSubmitting },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { confirmation: '' },
  })

  const onSubmit = handleSubmit(onConfirm)
  const isBusy = isSubmitting || isPending

  return (
    <View className='readable-column gap-6'>
      <View className='gap-2.5'>
        <UiBottomSheetTitle>{t('Reset app?')}</UiBottomSheetTitle>
        <BottomSheet.Description className='text-muted'>
          {t(
            'All accounts and the passcode will be deleted from this device. You will need each recovery phrase to restore your funds.',
          )}
        </BottomSheet.Description>
      </View>

      <Controller
        control={control}
        name='confirmation'
        render={({ field: { value, onChange, onBlur } }) => (
          <TextField isDisabled={isBusy}>
            <Label>{t('Type RESET to confirm')}</Label>
            <Input
              ref={inputRef}
              accessibilityLabel={t('Type RESET to confirm')}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              autoCapitalize='characters'
              autoComplete='off'
              autoCorrect={false}
              spellCheck={false}
              returnKeyType='done'
              onSubmitEditing={() => {
                if (isValid) void onSubmit()
              }}
            />
          </TextField>
        )}
      />

      <UiButtonPending
        size='lg'
        // Quiet until the word is typed: only then can it erase anything.
        variant={isValid ? 'danger' : 'tertiary'}
        isPending={isBusy}
        isDisabled={!isValid}
        onPress={() => void onSubmit()}
      >
        {t('Reset app')}
      </UiButtonPending>
    </View>
  )
}
