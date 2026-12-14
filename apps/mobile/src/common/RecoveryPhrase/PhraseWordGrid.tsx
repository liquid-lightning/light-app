import { Surface } from 'heroui-native'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

// Every hidden word shows the same mask, so the layout gives away no lengths.
const MASKED_WORD = '••••••'

type Props = {
  words: string[]
  isHidden: boolean
}

export function PhraseWordGrid({ words, isHidden }: Props) {
  return (
    <Surface
      className='flex-row flex-wrap px-2 py-3'
      accessibilityElementsHidden={isHidden}
      importantForAccessibility={isHidden ? 'no-hide-descendants' : 'auto'}
    >
      {words.map((word, index) => (
        <View key={index} className='w-1/2 flex-row items-baseline gap-2 px-3 py-2'>
          <UiText variant='label-medium' className='text-muted w-5 text-right'>
            {index + 1}
          </UiText>
          <UiText variant='body-large'>{isHidden ? MASKED_WORD : word}</UiText>
        </View>
      ))}
    </Surface>
  )
}
