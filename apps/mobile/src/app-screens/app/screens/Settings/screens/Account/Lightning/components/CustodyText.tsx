import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

/** What the service holds and what the user keeps (plan §5.4), shown before and after Enable. */
export function CustodyText() {
  const { t } = useTranslation()

  const lines = [
    t('The Lightning part is held by the service. The operator can spend it.'),
    t('If the service loses your node, channel funds may not come back.'),
    t('Your wallet keys never leave this phone.'),
    t('Your recovery phrase brings Lightning back while the service keeps your node.'),
    t('Moving money between the wallet and Lightning shows amounts on-chain.'),
  ]

  return (
    <View className='gap-2' accessibilityRole='list'>
      {lines.map(line => (
        <View key={line} className='flex-row gap-2'>
          <UiText variant='body-medium' className='text-muted'>
            •
          </UiText>
          <UiText variant='body-medium' className='text-muted shrink'>
            {line}
          </UiText>
        </View>
      ))}
    </View>
  )
}
