import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Button, Dialog, Input, Label, Spinner, TextField } from 'heroui-native'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import { useCSSVariable } from 'uniwind'
import { z } from 'zod'

import { emitter } from '@/core'
import { walletSessionStore } from '@/store/modules/wallet-session'

// Typed by the user, never translated: the confirmation is the same word in
// every locale, and case matters.
const CONFIRMATION_WORD = 'RESET'

const formSchema = z.object({
  confirmation: z.string().refine(value => value.trim() === CONFIRMATION_WORD),
})

type Props = {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/**
 * Erases the wallet and local auth from this device after a typed
 * confirmation. A successful reset needs no navigation: without a vault the
 * root guard returns to onboarding.
 */
export default function ResetWalletDialog({ isOpen, onOpenChange }: Props) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay />
        <KeyboardAvoidingView behavior='padding'>
          {/* Content unmounts on close, so the typed confirmation starts empty each time. */}
          <Dialog.Content>
            <ResetWalletForm onClose={() => onOpenChange(false)} />
          </Dialog.Content>
        </KeyboardAvoidingView>
      </Dialog.Portal>
    </Dialog>
  )
}

function ResetWalletForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const dangerForeground = useCSSVariable('--danger-foreground')

  const resetWallet = useMutation({
    mutationKey: ['wallet', 'reset'],
    mutationFn: walletSessionStore.reset,
  })

  const {
    control,
    handleSubmit,
    formState: { isValid, isSubmitting },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { confirmation: '' },
  })

  // The mutation cache records the failure; this dialog only tells the user.
  const onSubmit = handleSubmit(async () => {
    try {
      await resetWallet.mutateAsync()
      onClose()
    } catch {
      void emitter.emit('error', { message: t("Couldn't reset the wallet. Try again.") })
    }
  })

  const isPending = isSubmitting || resetWallet.isPending

  return (
    <View className='gap-5'>
      <View className='gap-1.5'>
        <Dialog.Title>{t('Reset wallet?')}</Dialog.Title>
        <Dialog.Description>
          {t(
            'The funds stay on-chain. Only the recovery phrase can bring the wallet back to this device.',
          )}
        </Dialog.Description>
      </View>

      <Controller
        control={control}
        name='confirmation'
        render={({ field: { value, onChange, onBlur, ref } }) => (
          <TextField isDisabled={isPending}>
            <Label>{t('Type RESET to confirm')}</Label>
            <Input
              ref={ref}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              placeholder={t('Type RESET to confirm')}
              autoCapitalize='characters'
              autoComplete='off'
              autoCorrect={false}
              spellCheck={false}
            />
          </TextField>
        )}
      />

      <View className='flex-row justify-end gap-3'>
        <Button variant='ghost' isDisabled={isPending} onPress={onClose}>
          {t('Back')}
        </Button>
        <Button variant='danger' isDisabled={!isValid || isPending} onPress={() => void onSubmit()}>
          {isPending && <Spinner size='sm' color={String(dangerForeground)} />}
          <Button.Label>{t('Reset')}</Button.Label>
        </Button>
      </View>
    </View>
  )
}
