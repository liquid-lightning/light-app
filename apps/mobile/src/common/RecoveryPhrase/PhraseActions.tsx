import { Button } from 'heroui-native'
import { CopyIcon, EyeOffIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

import { useSensitiveClipboard } from './use-sensitive-clipboard'

const log = logger.child({ module: 'recovery-phrase' })

type Props = {
  phrase: string
  /** Hides the words again; none while they are hidden. */
  onHide?: () => void
  /** The page's own action, after the copy. */
  children?: ReactNode
}

/** What to do with a phrase under its words. Quiet on purpose: writing them down is the way. */
export function PhraseActions({ phrase, onHide, children }: Props) {
  const { t } = useTranslation()
  const copySensitiveText = useSensitiveClipboard()

  const copyPhrase = async () => {
    try {
      await copySensitiveText(phrase)

      void emitter.emit('success', {
        message: t('Phrase copied. The clipboard clears in a minute.'),
      })
    } catch (error) {
      log.error('Copying the recovery phrase failed', error)

      void emitter.emit('error', { message: t("Couldn't copy the phrase.") })
    }
  }

  return (
    <View className='flex-row justify-center'>
      {onHide && (
        <Button variant='ghost' size='sm' accessibilityLabel={t('Hide phrase')} onPress={onHide}>
          <UiLucideIcon as={EyeOffIcon} size={16} className='text-foreground' />
          <Button.Label>{t('Hide')}</Button.Label>
        </Button>
      )}
      <Button
        variant='ghost'
        size='sm'
        accessibilityLabel={t('Copy phrase')}
        onPress={() => void copyPhrase()}
      >
        <UiLucideIcon as={CopyIcon} size={16} className='text-foreground' />
        <Button.Label>{t('Copy')}</Button.Label>
      </Button>
      {children}
    </View>
  )
}
