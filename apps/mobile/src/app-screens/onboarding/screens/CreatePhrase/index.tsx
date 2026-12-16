import { Link } from 'expo-router'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { Alert, Button, Description } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useGeneratedPhrase } from '@/app-screens/onboarding/components/GeneratedPhraseProvider'
import { OnboardingPage } from '@/app-screens/onboarding/components/OnboardingPage'
import { PhraseWordGrid } from '@/common/RecoveryPhrase/PhraseWordGrid'
import { useSensitiveClipboard } from '@/common/RecoveryPhrase/use-sensitive-clipboard'
import { emitter } from '@/core'
import { logger } from '@/core/logging'

const log = logger.child({ module: 'create-phrase' })

export default function CreatePhrase() {
  // A per-screen key: verify stacks on top of this screen, and its unmount
  // must not lift the block while the phrase is still mounted here.
  usePreventScreenCapture('create-phrase')

  const { t } = useTranslation()
  const { phrase, words, regenerate } = useGeneratedPhrase()
  const copySensitiveText = useSensitiveClipboard()

  // The phrase starts hidden against shoulder surfing. Continuing requires it
  // to have been shown at least once, for this phrase and not a replaced one.
  const [isVisible, setIsVisible] = useState(false)
  const [revealedPhrase, setRevealedPhrase] = useState<string | null>(null)

  const hasRevealedPhrase = revealedPhrase === phrase

  const toggleVisibility = () => {
    if (!isVisible) setRevealedPhrase(phrase)
    setIsVisible(!isVisible)
  }

  const replacePhrase = () => {
    regenerate()
    setIsVisible(false)
  }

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

  const visibilityLabel = isVisible ? t('Hide phrase') : t('Show phrase')

  return (
    <OnboardingPage
      title={t('Recovery phrase')}
      footer={
        <>
          {!hasRevealedPhrase && (
            <Description className='text-center'>
              {t('Show the phrase and write it down to continue.')}
            </Description>
          )}
          <Link href='/onboarding/verify' asChild>
            <Button size='lg' isDisabled={!hasRevealedPhrase}>
              {t('I saved the phrase')}
            </Button>
          </Link>
        </>
      }
    >
      <Alert status='warning'>
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Description>
            {t(
              'Keep this recovery phrase safe, offline if possible. Anyone with the phrase controls the funds.',
            )}
          </Alert.Description>
        </Alert.Content>
      </Alert>

      <PhraseWordGrid words={words} isHidden={!isVisible} />

      <View className='flex-row gap-3'>
        <Button className='flex-1' variant='secondary' onPress={toggleVisibility}>
          {visibilityLabel}
        </Button>
        <Button className='flex-1' variant='secondary' onPress={() => void copyPhrase()}>
          {t('Copy phrase')}
        </Button>
      </View>

      <Button variant='ghost' onPress={replacePhrase}>
        {t('New phrase')}
      </Button>
    </OnboardingPage>
  )
}
