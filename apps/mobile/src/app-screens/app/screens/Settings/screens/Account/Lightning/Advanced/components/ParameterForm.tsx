import { zodResolver } from '@hookform/resolvers/zod'
import { Button, Description, FieldError, Input, TextField } from 'heroui-native'
import type { ReactNode } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { MsatAmountField } from '@/app-screens/app/components/MsatAmountField'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'

type Props = {
  /** Names the field for a screen reader; the sheet's title shows it. */
  label: string
  /** As it is set now; null: not set yet. */
  initial: string | null
  /** What is wrong with the typed text; null when it can be saved. */
  issueOf: (text: string) => string | null
  /** An amount in this asset; none: text, or a whole number. */
  amountAsset?: LightningDisplayAsset
  isNumber?: boolean
  placeholder?: string
  /** How to type it. */
  hint?: string
  /** What it risks, before it is saved. */
  note?: ReactNode
  onSave: (text: string) => void
  /** Leaves it to the node again; one the node needs can't be left. */
  onRemove?: () => void
}

/** Sets one of the node's own parameters, typed as the node takes it. */
export function ParameterForm({
  label,
  initial,
  issueOf,
  amountAsset,
  isNumber = false,
  placeholder,
  hint,
  note,
  onSave,
  onRemove,
}: Props) {
  const { t } = useTranslation()
  const formSchema = z.object({
    value: z.string().superRefine((text, ctx) => {
      const issue = issueOf(text.trim())

      if (issue !== null) ctx.addIssue({ code: 'custom', message: issue })
    }),
  })
  const {
    control,
    handleSubmit,
    formState: { isValid },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { value: initial ?? '' },
  })

  return (
    <>
      <Controller
        control={control}
        name='value'
        render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => {
          if (amountAsset) {
            return (
              <MsatAmountField
                ref={ref}
                value={value}
                onChange={onChange}
                onBlur={onBlur}
                error={error?.message}
                asset={amountAsset}
                label={label}
                placeholder={placeholder}
                isDisabled={false}
              />
            )
          }

          return (
            <TextField isInvalid={!!error}>
              <Input
                ref={ref}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder={placeholder}
                accessibilityLabel={label}
                keyboardType={isNumber ? 'number-pad' : 'default'}
                autoCapitalize='none'
                autoCorrect={false}
                spellCheck={false}
              />
              {hint !== undefined && <Description>{hint}</Description>}
              <FieldError>{error?.message}</FieldError>
            </TextField>
          )
        }}
      />
      {note}
      <Button
        size='lg'
        isDisabled={!isValid}
        onPress={() => void handleSubmit(({ value }) => onSave(value.trim()))()}
      >
        {t('Save')}
      </Button>
      {initial !== null && onRemove && (
        <Button size='lg' variant='tertiary' onPress={onRemove}>
          {t('Remove')}
        </Button>
      )}
    </>
  )
}
