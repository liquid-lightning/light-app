import { zodResolver } from '@hookform/resolvers/zod'
import type { WalletId } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import { FieldError, Input, Label, TextField } from 'heroui-native'
import { useMemo } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { walletMutations } from '@/api/modules/wallet'
import { MAX_ACCOUNT_NAME_LENGTH } from '@/app-screens/app/components/account-name'
import { emitter } from '@/core'
import UiButtonPending from '@/ui/UiButton/pending'

type Props = {
  walletId: WalletId
}

/** Derives the next account from `walletId`'s recovery phrase. */
export function CreateAccountForm({ walletId }: Props) {
  const { t } = useTranslation()
  const createAccount = useMutation(walletMutations.createAccount())

  const formSchema = useMemo(
    () =>
      z.object({
        name: z.string().trim().max(MAX_ACCOUNT_NAME_LENGTH, t('The name is too long.')),
      }),
    [t],
  )

  const {
    control,
    handleSubmit,
    formState: { isSubmitting, errors },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: '' },
  })

  // The core selects the new account. It refuses only a wallet that is gone,
  // which the page leaves as soon as it is, so the user gets a localized
  // message and the mutation cache records the failure.
  const onSubmit = handleSubmit(async values => {
    try {
      // An empty name lets the core number the account.
      await createAccount.mutateAsync({ name: values.name || undefined, walletId })
    } catch {
      void emitter.emit('error', { message: t("Couldn't create the account. Try again.") })
      return
    }

    router.back()
  })

  const isPending = isSubmitting || createAccount.isPending

  return (
    <View className='gap-6'>
      <Controller
        control={control}
        name='name'
        render={({ field: { value, onChange, onBlur, ref } }) => (
          <TextField isDisabled={isPending} isInvalid={!!errors.name}>
            <Label>{t('Name (optional)')}</Label>
            <Input
              ref={ref}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              placeholder={t('Account name')}
              maxLength={MAX_ACCOUNT_NAME_LENGTH}
              returnKeyType='done'
              onSubmitEditing={() => void onSubmit()}
            />
            <FieldError>{errors.name?.message}</FieldError>
          </TextField>
        )}
      />

      <UiButtonPending
        size='lg'
        isPending={isPending}
        isDisabled={isPending}
        onPress={() => void onSubmit()}
      >
        {t('Create account')}
      </UiButtonPending>
    </View>
  )
}
