import { zodResolver } from '@hookform/resolvers/zod'
import type { InvoiceOptions } from '@repo/wallet-core'
import {
  Button,
  Description,
  FieldError,
  Input,
  Label,
  Radio,
  RadioGroup,
  TextField,
} from 'heroui-native'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { splitList } from '../../form-scalars'

export type ExposedChannels = NonNullable<InvoiceOptions['exposePrivateChannels']>

// What the node takes for `exposeprivatechannels`: every one, none, or the named ones.
const MODES = ['all', 'none', 'scids'] as const

type Props = {
  /** Null: not set yet. */
  value: ExposedChannels | null
  onSave: (value: ExposedChannels) => void
  /** Leaves it to the node again. */
  onRemove: () => void
}

/** Which private channels the invoice names. */
export function PrivateChannelsForm({ value, onSave, onRemove }: Props) {
  const { t } = useTranslation()
  const formSchema = z
    .object({ mode: z.enum(MODES), scids: z.string() })
    .superRefine(({ mode, scids }, ctx) => {
      if (mode === 'scids' && splitList(scids).length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['scids'],
          message: t('Enter at least one short channel ID.'),
        })
      }
    })
  const {
    control,
    handleSubmit,
    formState: { isValid },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: {
      mode: ((): (typeof MODES)[number] => {
        if (Array.isArray(value)) return 'scids'

        return value === false ? 'none' : 'all'
      })(),
      scids: Array.isArray(value) ? value.join(', ') : '',
    },
  })
  const mode = useWatch({ control, name: 'mode' })
  const labels = { all: t('All'), none: t('None'), scids: t('Short channel IDs') }

  const save = handleSubmit(values => {
    switch (values.mode) {
      case 'all':
        return onSave(true)
      case 'none':
        return onSave(false)
      case 'scids':
        return onSave(splitList(values.scids))
    }
  })

  return (
    <>
      <Controller
        control={control}
        name='mode'
        render={({ field: { value: selected, onChange } }) => (
          <RadioGroup
            accessibilityLabel={t('Private channels')}
            value={selected}
            onValueChange={onChange}
          >
            {MODES.map(option => (
              <RadioGroup.Item key={option} value={option}>
                <Label>{labels[option]}</Label>
                <Radio />
              </RadioGroup.Item>
            ))}
          </RadioGroup>
        )}
      />
      {mode === 'scids' && (
        <Controller
          control={control}
          name='scids'
          render={({ field: { value: text, onChange, onBlur, ref }, fieldState: { error } }) => (
            <TextField isInvalid={!!error}>
              <Input
                ref={ref}
                value={text}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder='848291x1204x1, 851002x88x0'
                accessibilityLabel={t('Short channel IDs')}
                autoCapitalize='none'
                autoCorrect={false}
                spellCheck={false}
              />
              <Description>{t('Separated by commas')}</Description>
              <FieldError>{error?.message}</FieldError>
            </TextField>
          )}
        />
      )}
      <Button size='lg' isDisabled={!isValid} onPress={() => void save()}>
        {t('Save')}
      </Button>
      {value !== null && (
        <Button size='lg' variant='tertiary' onPress={onRemove}>
          {t('Remove')}
        </Button>
      )}
    </>
  )
}
