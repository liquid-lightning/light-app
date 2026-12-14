import { zodResolver } from '@hookform/resolvers/zod'
import type { AccountGroupId } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Button, Dialog, FieldError, Input, Label, TextField } from 'heroui-native'
import { useMemo } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import { z } from 'zod'

import { walletMutations } from '@/api/modules/wallet'
import { MAX_ACCOUNT_NAME_LENGTH } from '@/app-screens/app/components/account-name'
import { emitter } from '@/core'
import UiButtonPending from '@/ui/UiButton/pending'

type Props = {
  accountGroupId: AccountGroupId
  name: string
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

type FormProps = {
  accountGroupId: AccountGroupId
  name: string
  onClose: () => void
}

export function RenameAccountDialog({ accountGroupId, name, isOpen, onOpenChange }: Props) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay />
        <KeyboardAvoidingView behavior='padding'>
          {/* Content unmounts on close, so the field starts from the current name each time. */}
          <Dialog.Content>
            <RenameAccountForm
              accountGroupId={accountGroupId}
              name={name}
              onClose={() => onOpenChange(false)}
            />
          </Dialog.Content>
        </KeyboardAvoidingView>
      </Dialog.Portal>
    </Dialog>
  )
}

function RenameAccountForm({ accountGroupId, name, onClose }: FormProps) {
  const { t } = useTranslation()
  const renameAccount = useMutation(walletMutations.renameAccount())

  const formSchema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, t('Enter an account name.'))
          .max(MAX_ACCOUNT_NAME_LENGTH, t('The name is too long.')),
      }),
    [t],
  )

  const {
    control,
    handleSubmit,
    formState: { isValid, isSubmitting, errors },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { name },
  })

  // The mutation cache records the failure; this dialog only tells the user.
  const onSubmit = handleSubmit(async values => {
    try {
      await renameAccount.mutateAsync({ accountGroupId, name: values.name })
      onClose()
    } catch {
      void emitter.emit('error', { message: t("Couldn't rename the account. Try again.") })
    }
  })

  const isPending = isSubmitting || renameAccount.isPending

  return (
    <View className='gap-5'>
      <Dialog.Title>{t('Rename account')}</Dialog.Title>

      <Controller
        control={control}
        name='name'
        render={({ field: { value, onChange, onBlur, ref } }) => (
          <TextField isDisabled={isPending} isInvalid={!!errors.name}>
            <Label>{t('Account name')}</Label>
            <Input
              ref={ref}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              maxLength={MAX_ACCOUNT_NAME_LENGTH}
              autoFocus
              returnKeyType='done'
              onSubmitEditing={() => void onSubmit()}
            />
            <FieldError>{errors.name?.message}</FieldError>
          </TextField>
        )}
      />

      <View className='flex-row justify-end gap-3'>
        <Button variant='ghost' isDisabled={isPending} onPress={onClose}>
          {t('Cancel')}
        </Button>
        <UiButtonPending
          isPending={isPending}
          isDisabled={!isValid || isPending}
          onPress={() => void onSubmit()}
        >
          {t('Save')}
        </UiButtonPending>
      </View>
    </View>
  )
}
