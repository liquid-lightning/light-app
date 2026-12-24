import { zodResolver } from '@hookform/resolvers/zod'
import type { AccountGroupId } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { FieldError, Input, type InputRef, Label, TextField } from 'heroui-native'
import { type RefObject, useMemo, useRef } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { walletMutations } from '@/api/modules/wallet'
import { MAX_ACCOUNT_NAME_LENGTH } from '@/app-screens/app/account-name'
import { emitter } from '@/core'
import UiBottomSheetControlled from '@/ui/UiBottomSheet/controlled'
import UiButtonPending from '@/ui/UiButton/pending'

type Props = {
  accountGroupId: AccountGroupId
  name: string
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

type FormProps = {
  name: string
  inputRef: RefObject<InputRef | null>
  isPending: boolean
  onSubmit: (name: string) => Promise<void>
}

export function RenameAccountSheet({ accountGroupId, name, isOpen, onOpenChange }: Props) {
  const { t } = useTranslation()
  const inputRef = useRef<InputRef>(null)
  const renameAccount = useMutation(walletMutations.renameAccount())

  // The mutation cache records the failure; this sheet only tells the user.
  const rename = async (newName: string) => {
    try {
      await renameAccount.mutateAsync({ accountGroupId, name: newName })
    } catch {
      void emitter.emit('error', { message: t("Couldn't rename the account. Try again.") })
      return
    }

    onOpenChange(false)
  }

  return (
    <UiBottomSheetControlled
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t('Rename account')}
      isBusy={renameAccount.isPending}
      onDidPresent={() => inputRef.current?.focus()}
    >
      <RenameAccountForm
        name={name}
        inputRef={inputRef}
        isPending={renameAccount.isPending}
        onSubmit={rename}
      />
    </UiBottomSheetControlled>
  )
}

function RenameAccountForm({ name, inputRef, isPending, onSubmit }: FormProps) {
  const { t } = useTranslation()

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
    formState: { isValid, errors },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { name },
  })

  const submit = handleSubmit(values => onSubmit(values.name))

  return (
    <>
      <Controller
        control={control}
        name='name'
        render={({ field: { value, onChange, onBlur, ref } }) => (
          <TextField isDisabled={isPending} isInvalid={!!errors.name}>
            <Label>{t('Account name')}</Label>
            <Input
              ref={element => {
                ref(element)
                inputRef.current = element
              }}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              maxLength={MAX_ACCOUNT_NAME_LENGTH}
              returnKeyType='done'
              onSubmitEditing={() => void submit()}
            />
            <FieldError>{errors.name?.message}</FieldError>
          </TextField>
        )}
      />

      <UiButtonPending
        size='lg'
        isPending={isPending}
        isDisabled={!isValid}
        onPress={() => void submit()}
      >
        {t('Save')}
      </UiButtonPending>
    </>
  )
}
