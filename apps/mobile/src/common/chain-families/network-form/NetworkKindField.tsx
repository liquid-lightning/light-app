import { Label, Radio, RadioGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

type Props<K extends string> = {
  /** The family's network kinds, in the order offered. */
  kinds: readonly K[]
  labels: Readonly<Record<K, string>>
  value: K
  onChange: (kind: K) => void
  isDisabled: boolean
}

/** Which kind of network of its family a new network is. */
export function NetworkKindField<K extends string>({
  kinds,
  labels,
  value,
  onChange,
  isDisabled,
}: Props<K>) {
  const { t } = useTranslation()

  return (
    <View className='gap-2'>
      <Label>{t('Network kind')}</Label>
      <RadioGroup
        accessibilityLabel={t('Network kind')}
        value={value}
        isDisabled={isDisabled}
        onValueChange={next => {
          const kind = kinds.find(candidate => candidate === next)

          if (kind) onChange(kind)
        }}
      >
        {kinds.map(kind => (
          <RadioGroup.Item key={kind} value={kind}>
            <Label>{labels[kind]}</Label>
            <Radio />
          </RadioGroup.Item>
        ))}
      </RadioGroup>
    </View>
  )
}
