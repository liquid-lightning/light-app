import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { BottomSheet, FieldError, Input, Label, TextField } from 'heroui-native'
import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { walletMutations } from '@/api/modules/wallet'
import { MAX_ACCOUNT_NAME_LENGTH } from '@/app-screens/app/account-name'
import type { WalletEntry } from '@/common/wallets'
import { emitter } from '@/core'
import UiBottomSheetControlled from '@/ui/UiBottomSheet/controlled'
import UiButtonPending from '@/ui/UiButton/pending'

type Props = {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** The recovery phrase the account derives from. */
  wallet: WalletEntry
}

/** Derives the next account from a recovery phrase and selects it. */
export function AddAccountSheet({ isOpen, onOpenChange, wallet }: Props) {
  const { t } = useTranslation()
  const createAccount = useMutation(walletMutations.createAccount())

  // The core refuses only a wallet that is gone, which the page leaves as soon as it is, so the
  // user gets a localized message and the mutation cache records the failure.
  const add = async (name: string) => {
    try {
      // An empty name lets the core number the account.
      await createAccount.mutateAsync({ name: name || undefined, walletId: wallet.walletId })
    } catch {
      void emitter.emit('error', { message: t("Couldn't create the account. Try again.") })
      return
    }

    onOpenChange(false)
  }

  return (
    <UiBottomSheetControlled
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t('Add account')}
      isBusy={createAccount.isPending}
    >
      <BottomSheet.Description className='text-muted'>
        {t('Creates the next account from Phrase {{number}}.', { number: wallet.number })}
      </BottomSheet.Description>
      <AddAccountForm
        nextAccountName={wallet.nextAccountName}
        isPending={createAccount.isPending}
        onSubmit={add}
      />
    </UiBottomSheetControlled>
  )
}

type FormProps = {
  nextAccountName: string
  isPending: boolean
  onSubmit: (name: string) => Promise<void>
}

function AddAccountForm({ nextAccountName, isPending, onSubmit }: FormProps) {
  const { t } = useTranslation()
  // The name the core gives an account left without one. Kept: adding it moves on to the next.
  const [defaultName] = useState(nextAccountName)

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
    formState: { errors },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: '' },
  })

  const submit = handleSubmit(({ name }) => onSubmit(name))

  return (
    <>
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
              placeholder={defaultName}
              maxLength={MAX_ACCOUNT_NAME_LENGTH}
              returnKeyType='done'
              onSubmitEditing={() => void submit()}
            />
            <FieldError>{errors.name?.message}</FieldError>
          </TextField>
        )}
      />

      <UiButtonPending size='lg' isPending={isPending} onPress={() => void submit()}>
        {t('Add account')}
      </UiButtonPending>
    </>
  )
}
