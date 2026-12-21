import { Button, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

import { AuthHeader } from '../AuthHeader'

type Props = {
  onReset: () => void
}

/**
 * The lock no passcode opens any more: the way back to the wallet, step by
 * step, and its first step as the one action.
 */
export function PermanentLockStep({ onReset }: Props) {
  const { t } = useTranslation()

  const steps = [
    {
      title: t('Reset the app'),
      description: t('Erases the wallets and the passcode on this phone.'),
    },
    {
      title: t('Restore the wallet'),
      description: t('Enter your 12 or 24 word recovery phrase.'),
    },
    {
      title: t('Set a new passcode'),
      description: t('Then the wallet opens as before.'),
    },
  ]

  return (
    <>
      <AuthHeader
        title={t('App locked')}
        hint={t('Too many wrong passcodes. The way back takes your recovery phrase.')}
      />

      {/* The order is the information: each step needs the one before it. */}
      <View className='mt-8'>
        <Separator />
        {steps.map((step, index) => (
          <Fragment key={step.title}>
            {index > 0 && <Separator />}
            <View className='flex-row gap-3.5 py-4'>
              {/* In the title's type, so the number sits on the title's line. */}
              <UiText variant='body-large' className='text-muted w-4 font-medium tabular-nums'>
                {index + 1}
              </UiText>
              <View className='flex-1 gap-0.5'>
                <UiText variant='body-large' className='font-medium'>
                  {step.title}
                </UiText>
                <UiText variant='body-medium' className='text-muted'>
                  {step.description}
                </UiText>
              </View>
            </View>
          </Fragment>
        ))}
        <Separator />
      </View>

      <UiText variant='body-medium' className='text-muted mt-4'>
        {t('The funds stay on-chain. Only the recovery phrase can bring them back.')}
      </UiText>

      <View className='mt-auto pt-8'>
        <Button size='lg' variant='danger-soft' onPress={onReset}>
          {t('Reset app')}
        </Button>
      </View>
    </>
  )
}
