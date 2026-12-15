import { Alert } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

/** What the service holds and what the user keeps (plan §5.4), shown before and after Enable. */
export function CustodyAlert() {
  const { t } = useTranslation()

  const lines = [
    t('The Lightning part is held by the service. The operator can spend it.'),
    t('If the service loses your node, channel funds may not come back.'),
    t('Your wallet keys never leave this phone.'),
    t('Your recovery phrase brings Lightning back while the service keeps your node.'),
    t('Moving money between the wallet and Lightning shows amounts on-chain.'),
  ]

  return (
    <Alert status='warning'>
      <Alert.Indicator />
      <Alert.Content className='gap-2'>
        <Alert.Title>{t('Custody')}</Alert.Title>
        <View className='gap-2' accessibilityRole='list'>
          {lines.map(line => (
            <View key={line} className='flex-row gap-2'>
              <Alert.Description>•</Alert.Description>
              <Alert.Description className='shrink'>{line}</Alert.Description>
            </View>
          ))}
        </View>
      </Alert.Content>
    </Alert>
  )
}
