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
import { type RefObject, useEffect, useRef } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { walletMutations } from '@/api/modules/wallet'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import UiButtonPending from '@/ui/UiButton/pending'

const log = logger.child({ module: 'reset-app-sheet' })

// Typed by the user, never translated: the confirmation is the same word in
// every locale, and case matters.
const CONFIRMATION_WORD = 'RESET'

const formSchema = z.object({
  confirmation: z.string().refine(value => value.trim() === CONFIRMATION_WORD),
})

type Props = {
  /** Setting it opens the sheet; the sheet closes itself and reports it. */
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

  // The sheet sizes itself to its content, so it opens only once the form is
  // rendered into it; the form leaves with the sheet, so the typed
  // confirmation starts empty each time. It closes only from inside (a swipe,
  // or the reset done), and `onDidDismiss` reports it: a sheet that was never
  // presented has nothing to dismiss, and the native side rejects the call.
  useEffect(() => {
    if (!isOpen) return

    sheetRef.current?.present().catch((error: unknown) => {
      log.error('Presenting the reset sheet failed', error)
      onOpenChange(false)
    })
  }, [isOpen, onOpenChange])

  return (
    <BottomSheet
      ref={sheetRef}
      // A reset under way is not abandoned halfway by a swipe.
      dismissible={!resetWallet.isPending}
      onDidPresent={() => inputRef.current?.focus()}
      onDidDismiss={() => onOpenChange(false)}
    >
      <BottomSheet.Content>
        {isOpen && (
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
        )}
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
        <BottomSheet.Title className='font-display text-[28px] leading-[34px] tracking-[-0.7px]'>
          {t('Reset app?')}
        </BottomSheet.Title>
        <BottomSheet.Description className='text-muted'>
          {t(
            'This erases every wallet and the passcode on this phone. The funds stay on-chain; only their recovery phrases can bring them back.',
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
        variant='danger-soft'
        isPending={isBusy}
        isDisabled={!isValid}
        onPress={() => void onSubmit()}
      >
        {t('Reset app')}
      </UiButtonPending>
    </View>
  )
}
