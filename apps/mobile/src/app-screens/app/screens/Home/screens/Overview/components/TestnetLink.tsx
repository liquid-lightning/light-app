import { router } from 'expo-router'
import { PressableFeedback } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { TestNetworkChip } from '@/common/TestNetworkChip'

/** Home's mark that every amount on it is test money; opens the networks, where it is turned off. */
export function TestnetLink() {
  const { t } = useTranslation()

  return (
    <PressableFeedback
      accessibilityRole='link'
      accessibilityLabel={t('Testnet')}
      accessibilityHint={t('Opens the networks')}
      className='rounded-full'
      hitSlop={8}
      // The header renders outside the screen's tree, so it pushes the page itself (no `Link`).
      onPress={() => router.push('/settings/networks')}
    >
      <TestNetworkChip label={t('Testnet')} />
    </PressableFeedback>
  )
}
