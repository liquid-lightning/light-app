import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import {
  type BottomSheetRef,
  Button,
  Description,
  FieldError,
  Label,
  Radio,
  RadioGroup,
  TextField,
} from 'heroui-native'
import { useRef } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { lightningQueries } from '@/api/modules/lightning'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { RecipientTextArea } from '@/app-screens/app/components/RecipientTextArea'
import { EditableFact } from '@/common/EditableFact'
import { shortId } from '@/helpers/formatters'

const ORIGINS = ['this', 'other'] as const

type Props = {
  /** The node the route starts at; null: this one. */
  value: string | null
  isDisabled: boolean
  onChange: (source: string | null) => void
}

/** Where the route starts; a press picks this node or names another. */
export function SourceRow({ value, isDisabled, onChange }: Props) {
  const { t } = useTranslation()
  const sheetRef = useRef<BottomSheetRef>(null)

  return (
    <EditableFact
      ref={sheetRef}
      label={t('From')}
      value={value === null ? t('This node') : shortId(value, 8)}
      isDisabled={isDisabled}
    >
      <SourceForm
        value={value}
        onSave={source => {
          onChange(source)
          sheetRef.current?.dismiss().catch(() => {})
        }}
      />
    </EditableFact>
  )
}

function SourceForm({
  value,
  onSave,
}: Pick<Props, 'value'> & { onSave: (source: string | null) => void }) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const node = useQuery(lightningQueries.node(scope))
  const formSchema = z
    .object({ origin: z.enum(ORIGINS), source: z.string() })
    .superRefine(({ origin, source }, ctx) => {
      if (origin === 'other' && source === '') {
        ctx.addIssue({
          code: 'custom',
          path: ['source'],
          message: t('Enter the source node ID.'),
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
      origin: ((): (typeof ORIGINS)[number] => (value === null ? 'this' : 'other'))(),
      source: value ?? '',
    },
  })
  const origin = useWatch({ control, name: 'origin' })
  const save = handleSubmit(values => onSave(values.origin === 'this' ? null : values.source))

  return (
    <>
      <Controller
        control={control}
        name='origin'
        render={({ field: { value: selected, onChange } }) => (
          <RadioGroup accessibilityLabel={t('From')} value={selected} onValueChange={onChange}>
            <RadioGroup.Item value='this'>
              <View className='shrink'>
                <Label>{t('This node')}</Label>
                {node.data && <Description>{shortId(node.data.id, 8, 7)}</Description>}
              </View>
              <Radio />
            </RadioGroup.Item>
            <RadioGroup.Item value='other'>
              <Label>{t('Another node')}</Label>
              <Radio />
            </RadioGroup.Item>
          </RadioGroup>
        )}
      />
      {origin === 'other' && (
        <Controller
          control={control}
          name='source'
          render={({ field: { value: text, onChange, onBlur, ref }, fieldState: { error } }) => (
            <TextField isInvalid={!!error}>
              <RecipientTextArea
                ref={ref}
                value={text}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder={t('Source node ID')}
                accessibilityLabel={t('Source node ID')}
              />
              <FieldError>{error?.message}</FieldError>
            </TextField>
          )}
        />
      )}
      <Button size='lg' isDisabled={!isValid} onPress={() => void save()}>
        {t('Save')}
      </Button>
    </>
  )
}
