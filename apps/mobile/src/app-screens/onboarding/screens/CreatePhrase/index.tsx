import { Link } from 'expo-router'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { Button, Description } from 'heroui-native'
import { CopyIcon, EyeOffIcon, RefreshCwIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useGeneratedPhrase } from '@/app-screens/onboarding/components/GeneratedPhraseProvider'
import { OnboardingPage } from '@/app-screens/onboarding/components/OnboardingPage'
import {
  ACTION_TRANSITION,
  ACTION_TRANSITION_TAG,
} from '@/app-screens/onboarding/shared-transition'
import { PhraseWordGrid } from '@/common/RecoveryPhrase/PhraseWordGrid'
import { useSensitiveClipboard } from '@/common/RecoveryPhrase/use-sensitive-clipboard'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import UiButtonForeground from '@/ui/UiButton/foreground'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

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

  const showPhrase = () => {
    setRevealedPhrase(phrase)
    setIsVisible(true)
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

  return (
    <OnboardingPage
      title={t('Recovery phrase')}
      description={
        <>
          {t('Keep this recovery phrase safe, offline if possible.')}{' '}
          <UiText variant='body-medium' className='text-foreground'>
            {t('Anyone with the phrase controls the funds.')}
          </UiText>
        </>
      }
      footer={
        <>
          {!hasRevealedPhrase && (
            <Description className='text-center'>
              {t('Show the phrase and write it down to continue.')}
            </Description>
          )}
          {/* Secondary on purpose: writing the words down is the way; a copy is a risk. */}
          <View className='flex-row justify-center'>
            {isVisible && (
              <Button
                variant='ghost'
                size='sm'
                accessibilityLabel={t('Hide phrase')}
                onPress={() => setIsVisible(false)}
              >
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
            <Button variant='ghost' size='sm' onPress={replacePhrase}>
              <UiLucideIcon as={RefreshCwIcon} size={16} className='text-foreground' />
              <Button.Label>{t('New phrase')}</Button.Label>
            </Button>
          </View>
          <Link href='/onboarding/verify' asChild>
            <UiButtonForeground
              size='lg'
              isDisabled={!hasRevealedPhrase}
              sharedTransitionTag={ACTION_TRANSITION_TAG}
              sharedTransitionStyle={ACTION_TRANSITION}
            >
              {t('I saved the phrase')}
            </UiButtonForeground>
          </Link>
        </>
      }
    >
      <PhraseWordGrid words={words} isHidden={!isVisible} onShow={showPhrase} />
    </OnboardingPage>
  )
}
