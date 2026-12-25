import { type BottomSheetRef, Button, Input, TagGroup, TextField } from 'heroui-native'
import { useRef } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { EditableFact } from '@/common/EditableFact'

import { splitList } from '../../form-scalars'
import { KNOWN_LAYERS } from '../route-check'

const isKnown = (layer: string) => KNOWN_LAYERS.some(known => known === layer)

type Props = {
  value: string[]
  isDisabled: boolean
  onChange: (layers: string[]) => void
}

/** The node's sets of routing data the check uses; a press picks them or names others. */
export function LayersRow({ value, isDisabled, onChange }: Props) {
  const { t } = useTranslation()
  const sheetRef = useRef<BottomSheetRef>(null)

  return (
    <EditableFact
      ref={sheetRef}
      label={t('Layers')}
      value={value.length === 0 ? t('None') : t('{{total}} selected', { total: value.length })}
      isDisabled={isDisabled}
    >
      <LayersForm
        value={value}
        onSave={layers => {
          onChange(layers)
          sheetRef.current?.dismiss().catch(() => {})
        }}
      />
    </EditableFact>
  )
}

function LayersForm({
  value,
  onSave,
}: Pick<Props, 'value'> & { onSave: (layers: string[]) => void }) {
  const { t } = useTranslation()
  const { control, handleSubmit } = useForm({
    defaultValues: {
      known: value.filter(isKnown),
      custom: value.filter(layer => !isKnown(layer)).join(', '),
    },
  })
  const save = handleSubmit(({ known, custom }) =>
    // A known one typed by name is still one layer.
    onSave([...new Set([...known, ...splitList(custom)])]),
  )

  return (
    <>
      <Controller
        control={control}
        name='known'
        render={({ field: { value: selected, onChange } }) => (
          <TagGroup
            selectionMode='multiple'
            selectedKeys={selected}
            onSelectionChange={keys => onChange(KNOWN_LAYERS.filter(layer => keys.has(layer)))}
          >
            <TagGroup.List>
              {KNOWN_LAYERS.map(layer => (
                <TagGroup.Item key={layer} id={layer}>
                  <TagGroup.ItemLabel>{layer}</TagGroup.ItemLabel>
                </TagGroup.Item>
              ))}
            </TagGroup.List>
          </TagGroup>
        )}
      />
      <Controller
        control={control}
        name='custom'
        render={({ field: { value: text, onChange, onBlur, ref } }) => (
          <TextField>
            <Input
              ref={ref}
              value={text}
              onChangeText={onChange}
              onBlur={onBlur}
              placeholder={t('Custom layer names, comma separated')}
              accessibilityLabel={t('Custom layer names, comma separated')}
              autoCapitalize='none'
              autoCorrect={false}
              spellCheck={false}
            />
          </TextField>
        )}
      />
      <Button size='lg' onPress={() => void save()}>
        {t('Save')}
      </Button>
    </>
  )
}
