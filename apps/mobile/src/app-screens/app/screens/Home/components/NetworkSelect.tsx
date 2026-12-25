import type { ChainId } from '@repo/wallet-core'
import { PressableFeedback } from 'heroui-native'
import { ChevronDownIcon } from 'lucide-react-native'
import { type ComponentProps, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Keyboard, View } from 'react-native'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { NetworkName } from './NetworkName'
import { NetworkSearchSheet } from './NetworkSearchSheet'

type Props = {
  /** Null while none is picked. */
  value: ChainId | null
  onChange: (chainId: ChainId) => void
  /** The list is up as the page opens, for a step that starts with it. */
  opensOnMount?: boolean
  isDisabled?: boolean
} & Pick<ComponentProps<typeof NetworkSearchSheet>, 'title' | 'description' | 'networks'>

/**
 * The network a move goes through, centred as `AssetTrigger` is, with a chevron to the list to
 * pick another one; the name alone when there is no other.
 */
export function NetworkSelect({
  value,
  onChange,
  opensOnMount = false,
  isDisabled = false,
  networks,
  ...list
}: Props) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(opensOnMount)
  const picked = networks.find(({ chain }) => chain.id === value)?.chain

  if (picked && networks.length === 1) {
    return (
      <View className='h-11 flex-row items-center justify-center gap-2'>
        <NetworkName chain={picked} />
      </View>
    )
  }

  return (
    <View className='items-center'>
      <PressableFeedback
        onPress={() => {
          Keyboard.dismiss()
          setIsOpen(true)
        }}
        isDisabled={isDisabled}
        accessibilityRole='button'
        accessibilityHint={t('Shows the networks')}
        className='h-11 max-w-full flex-row items-center justify-center gap-2 rounded-full px-2'
      >
        {picked && <NetworkName chain={picked} />}
        {!picked && <UiText variant='title-medium'>{t('Choose a network')}</UiText>}
        <UiLucideIcon as={ChevronDownIcon} size={18} className='text-muted' />
      </PressableFeedback>
      {isOpen && (
        <NetworkSearchSheet
          {...list}
          networks={networks}
          selectedId={value ?? undefined}
          onPick={onChange}
          onClosed={() => setIsOpen(false)}
        />
      )}
    </View>
  )
}
