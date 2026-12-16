import { Button, Description, FieldError, Input, Label, TextField } from 'heroui-native'
import { PlusIcon, XIcon } from 'lucide-react-native'
import { type Control, Controller, useFieldArray } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

import type { NetworkFormInput, NetworkFormOutput } from '../network-form-schema'

type Props = {
  control: Control<NetworkFormInput, unknown, NetworkFormOutput>
  isDisabled: boolean
}

/** HTTP headers sent to the backend, one name and value per row. */
export function HeadersField({ control, isDisabled }: Props) {
  const { t } = useTranslation()
  const { fields, append, remove } = useFieldArray({ control, name: 'headers' })

  return (
    <View className='gap-3'>
      <View className='flex-row items-center justify-between gap-2'>
        <Label>{t('Headers')}</Label>
        <Button
          variant='ghost'
          size='sm'
          isDisabled={isDisabled}
          onPress={() => append({ name: '', value: '' })}
        >
          <UiLucideIcon as={PlusIcon} size={16} className='text-accent' />
          <Button.Label>{t('Add')}</Button.Label>
        </Button>
      </View>

      {fields.map((field, index) => (
        <View key={field.id} className='flex-row items-start gap-2'>
          <Controller
            control={control}
            name={`headers.${index}.name`}
            render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
              <TextField className='flex-1' isDisabled={isDisabled} isInvalid={!!error}>
                <Input
                  ref={ref}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  placeholder={t('Header')}
                  accessibilityLabel={t('Header name')}
                  autoCapitalize='none'
                  autoCorrect={false}
                />
                <FieldError>{error?.message}</FieldError>
              </TextField>
            )}
          />
          <Controller
            control={control}
            name={`headers.${index}.value`}
            render={({ field: { value, onChange, onBlur, ref } }) => (
              <TextField className='flex-1' isDisabled={isDisabled}>
                <Input
                  ref={ref}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  placeholder={t('Value')}
                  accessibilityLabel={t('Header value')}
                  autoCapitalize='none'
                  autoCorrect={false}
                />
              </TextField>
            )}
          />
          <Button
            variant='ghost'
            size='sm'
            isIconOnly
            isDisabled={isDisabled}
            accessibilityLabel={t('Remove header')}
            onPress={() => remove(index)}
          >
            <UiLucideIcon as={XIcon} size={18} className='text-muted' />
          </Button>
        </View>
      ))}

      <Description>
        {t(
          'Sent with every request, for servers that require an API key (such as Authorization or x-api-key).',
        )}
      </Description>
    </View>
  )
}
