import { LIQUID_NETWORK_KINDS, type LiquidNetworkKind } from '@repo/wallet-core'
import { Label, Radio, RadioGroup } from 'heroui-native'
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
      <RadioGroup
        accessibilityLabel={t('Network kind')}
        value={value}
        isDisabled={isDisabled}
        onValueChange={next => {
          const network = NETWORK_KINDS.find(kind => kind === next)

          if (network) onChange(network)
        }}
      >
        {NETWORK_KINDS.map(kind => (
          <RadioGroup.Item key={kind} value={kind}>
            <Label>{labels[kind]}</Label>
            <Radio />
          </RadioGroup.Item>
        ))}
      </RadioGroup>
    </View>
  )
}
