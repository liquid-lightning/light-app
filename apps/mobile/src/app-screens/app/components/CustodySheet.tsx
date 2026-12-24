import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import UiBottomSheetControlled from '@/ui/UiBottomSheet/controlled'
import { UiText } from '@/ui/UiText'

type Props = {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/** What the Lightning service holds and what the user keeps (plan §5.4). */
export function CustodySheet({ isOpen, onOpenChange }: Props) {
  const { t } = useTranslation()

  const lines = [
    t('The service holds your Lightning balance. Its operator can spend it.'),
    t('If the service loses your node, channel funds may not come back.'),
    t('Your wallet keys never leave this phone.'),
    t(
      'After you restore your wallet, Lightning comes back only if the service still has your node.',
    ),
    t('Transfers between your wallet and Lightning are visible on-chain, including their amounts.'),
  ]

  return (
    <UiBottomSheetControlled isOpen={isOpen} onOpenChange={onOpenChange} title={t('Custody')}>
      <View className='gap-3' accessibilityRole='list'>
        {lines.map(line => (
          <View key={line} className='flex-row gap-2.5'>
            <UiText className='text-muted'>•</UiText>
            <UiText className='flex-1'>{line}</UiText>
          </View>
        ))}
      </View>
    </UiBottomSheetControlled>
  )
}
