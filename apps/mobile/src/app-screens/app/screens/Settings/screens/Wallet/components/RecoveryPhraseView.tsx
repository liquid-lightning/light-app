import { router } from 'expo-router'
import { Alert, Button } from 'heroui-native'
import { CopyIcon, EyeIcon, EyeOffIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { PhraseWordGrid } from '@/common/RecoveryPhrase/PhraseWordGrid'
import { useSensitiveClipboard } from '@/common/RecoveryPhrase/use-sensitive-clipboard'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiPage } from '@/ui/UiPage'

const log = logger.child({ module: 'recovery-phrase' })

type Props = {
  phrase: string
}

/** The revealed phrase, still hidden until the user shows it. */
export function RecoveryPhraseView({ phrase }: Props) {
  const { t } = useTranslation()
  const copySensitiveText = useSensitiveClipboard()
  // Hidden against shoulder surfing until the user asks to see it.
  const [isHidden, setIsHidden] = useState(true)

  const words = phrase.trim().split(/\s+/u)
  const visibility = (() => {
    if (isHidden) return { label: t('Show phrase'), icon: EyeOffIcon }

    return { label: t('Hide phrase'), icon: EyeIcon }
  })()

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
    <UiPage
      className='gap-4'
      footerClassName='pt-4'
      footer={
        <Button size='lg' onPress={() => router.back()}>
          {t('Done')}
        </Button>
      }
    >
      <Alert status='warning'>
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Description>
            {t(
              "Never share the phrase. Anyone with the phrase controls the funds, and without the phrase a lost wallet can't be recovered.",
            )}
          </Alert.Description>
        </Alert.Content>
      </Alert>

      <PhraseWordGrid words={words} isHidden={isHidden} onShow={() => setIsHidden(false)} />

      <View className='flex-row gap-3'>
        <Button variant='secondary' className='flex-1' onPress={() => void copyPhrase()}>
          <UiLucideIcon as={CopyIcon} size={16} className='text-foreground' />
          <Button.Label>{t('Copy phrase')}</Button.Label>
        </Button>
        <Button
          variant='secondary'
          isIconOnly
          accessibilityLabel={visibility.label}
          onPress={() => setIsHidden(!isHidden)}
        >
          <UiLucideIcon as={visibility.icon} size={18} className='text-foreground' />
        </Button>
      </View>
    </UiPage>
  )
}
