import { Link } from 'expo-router'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { Button, Description } from 'heroui-native'
import { RefreshCwIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useGeneratedPhrase } from '@/app-screens/onboarding/components/GeneratedPhraseProvider'
import { OnboardingPage } from '@/app-screens/onboarding/components/OnboardingPage'
import {
  ACTION_TRANSITION,
  ACTION_TRANSITION_TAG,
} from '@/app-screens/onboarding/shared-transition'
import { KeepPhraseSafe } from '@/common/RecoveryPhrase/KeepPhraseSafe'
import { PhraseActions } from '@/common/RecoveryPhrase/PhraseActions'
import { PhraseWordGrid } from '@/common/RecoveryPhrase/PhraseWordGrid'
import UiButtonForeground from '@/ui/UiButton/foreground'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

export default function CreatePhrase() {
  // A per-screen key: verify stacks on top of this screen, and its unmount
  // must not lift the block while the phrase is still mounted here.
  usePreventScreenCapture('create-phrase')

  const { t } = useTranslation()
  const { phrase, words, regenerate } = useGeneratedPhrase()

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

  return (
    <OnboardingPage
      title={t('Recovery phrase')}
      description={<KeepPhraseSafe />}
      footer={
        <>
          {!hasRevealedPhrase && (
            <Description className='text-center'>
              {t('Show the phrase and write it down to continue.')}
            </Description>
          )}
          <PhraseActions phrase={phrase} onHide={isVisible ? () => setIsVisible(false) : undefined}>
            <Button variant='ghost' size='sm' onPress={replacePhrase}>
              <UiLucideIcon as={RefreshCwIcon} size={16} className='text-foreground' />
              <Button.Label>{t('New phrase')}</Button.Label>
            </Button>
          </PhraseActions>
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
