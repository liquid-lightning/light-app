import { LIQUID_NETWORK_KINDS, type LiquidNetworkKind } from '@repo/wallet-core'
import { Label, Select } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

const NETWORK_KINDS = [
  LIQUID_NETWORK_KINDS.MAINNET,
  LIQUID_NETWORK_KINDS.TESTNET,
  LIQUID_NETWORK_KINDS.REGTEST,
] as const satisfies readonly LiquidNetworkKind[]

type Props = {
  value: LiquidNetworkKind
  onChange: (network: LiquidNetworkKind) => void
  isDisabled: boolean
}

/** Which Liquid network a new network is: mainnet, testnet or a custom regtest. */
export function NetworkKindField({ value, onChange, isDisabled }: Props) {
  const { t } = useTranslation()
  // The public networks' names are proper names, kept as they are in every language.
  const labels: Record<LiquidNetworkKind, string> = {
    [LIQUID_NETWORK_KINDS.MAINNET]: 'Liquid',
    [LIQUID_NETWORK_KINDS.TESTNET]: 'Liquid Testnet',
    [LIQUID_NETWORK_KINDS.REGTEST]: t('Regtest (custom)'),
  }

  return (
    <View className='gap-2'>
      <Label>{t('Network kind')}</Label>
      <Select
        presentation='dialog'
        value={{ value, label: labels[value] }}
        isDisabled={isDisabled}
        onValueChange={option => {
          const network = NETWORK_KINDS.find(kind => kind === option?.value)

          if (network) onChange(network)
        }}
      >
        <Select.Trigger accessibilityLabel={t('Network kind')}>
          <Select.Value placeholder={t('Network kind')} />
          <Select.TriggerIndicator />
        </Select.Trigger>
        <Select.Portal>
          <Select.Overlay />
          <Select.Content presentation='dialog'>
            <Select.ListLabel>{t('Network kind')}</Select.ListLabel>
            {NETWORK_KINDS.map(kind => (
              <Select.Item key={kind} value={kind} label={labels[kind]}>
                <Select.ItemLabel />
                <Select.ItemIndicator />
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Portal>
      </Select>
    </View>
  )
}
