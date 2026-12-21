import { Button, Surface } from 'heroui-native'
import { EyeIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import UiButtonForeground from '@/ui/UiButton/foreground'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

type Props = {
  words: string[]
  isHidden: boolean
  /** Shown over the hidden words as a "Show phrase" action. */
  onShow?: () => void
}

/** Two columns: 12 words in 6 rows, 24 in 12 (the page scrolls). */
function toRows(words: string[]) {
  const rows: { index: number; word: string }[][] = []
  words.forEach((word, index) => {
    if (index % 2 === 0) rows.push([])
    rows[rows.length - 1]!.push({ index, word })
  })
  return rows
}

/**
 * The phrase as numbered word tiles. Hidden words are never rendered: every
 * tile shows the same bar, so the layout gives away no lengths, and nothing is
 * there to read through a blur or a screen reader.
 */
export function PhraseWordGrid({ words, isHidden, onShow }: Props) {
  const { t } = useTranslation()

  return (
    <View>
      <View
        className='gap-2'
        accessibilityElementsHidden={isHidden}
        importantForAccessibility={isHidden ? 'no-hide-descendants' : 'auto'}
      >
        {toRows(words).map(row => (
          <View key={row[0]!.index} className='flex-row gap-2'>
            {row.map(({ index, word }) => (
              <Surface
                key={index}
                className='h-11 flex-1 flex-row items-center gap-2.5 rounded-[14px] px-3.5 py-0'
              >
                <UiText variant='label-medium' className='text-muted w-5 text-right'>
                  {index + 1}
                </UiText>
                {isHidden ? (
                  <View className='bg-foreground/10 h-2 w-16 rounded-full' />
                ) : (
                  <UiText className='font-display text-[17px] leading-[22px]'>{word}</UiText>
                )}
              </Surface>
            ))}
          </View>
        ))}
      </View>

      {isHidden && onShow !== undefined && (
        <View className='bg-background/70 absolute inset-0 items-center justify-center gap-3 rounded-[18px]'>
          <UiButtonForeground size='md' onPress={onShow}>
            <UiLucideIcon as={EyeIcon} size={18} className='text-background' />
            <Button.Label className='text-background'>{t('Show phrase')}</Button.Label>
          </UiButtonForeground>
          <UiText variant='body-small' className='text-foreground'>
            {t('Make sure no one can see your screen.')}
          </UiText>
        </View>
      )}
    </View>
  )
}
