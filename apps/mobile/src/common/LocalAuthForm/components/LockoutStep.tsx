import { Button, Surface } from 'heroui-native'
import { RotateCcwIcon, ShieldOffIcon, TimerIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiIconBadge } from '@/ui/UiIconBadge'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { LockoutCountdown } from './LockoutCountdown'

type Props = {
  /** When a timed lockout ends; `null` with `isPermanentlyLocked`. */
  lockDeadline: number | null
  isPermanentlyLocked: boolean
  onLockExpired: () => void
  onReset: () => void
}

/** Too many wrong passcodes: a countdown, or only the reset once the lock is permanent. */
export function LockoutStep({ lockDeadline, isPermanentlyLocked, onLockExpired, onReset }: Props) {
  const { t } = useTranslation()

  const copy = (() => {
    if (isPermanentlyLocked) {
      return {
        icon: ShieldOffIcon,
        title: t('App Locked'),
        description: t(
          'Your app has been locked due to too many failed attempts. Reset the app to continue.',
        ),
      }
    }

    return {
      icon: TimerIcon,
      title: t('Too Many Attempts'),
      description: t('Please wait before trying again'),
    }
  })()

  return (
    <>
      <View className='my-auto items-center py-6'>
        <UiIconBadge icon={copy.icon} tone='danger' className='mb-6' />

        <UiText variant='headline-medium' className='text-foreground mb-2 text-center'>
          {copy.title}
        </UiText>

        <UiText variant='body-medium' className='text-muted max-w-70 text-center'>
          {copy.description}
        </UiText>

        {!isPermanentlyLocked && lockDeadline !== null && (
          <Surface className='mt-8 items-center px-8 py-5'>
            <UiText variant='caption2' className='text-muted mb-1'>
              {t('Try again in')}
            </UiText>
            <LockoutCountdown key={lockDeadline} deadline={lockDeadline} onFinish={onLockExpired}>
              {time => (
                <UiText variant='display-small' className='text-foreground font-mono'>
                  {time}
                </UiText>
              )}
            </LockoutCountdown>
          </Surface>
        )}
      </View>

      <View className='pb-2'>
        {(() => {
          if (isPermanentlyLocked) {
            return (
              <Button size='lg' variant='danger' onPress={onReset}>
                <UiLucideIcon as={RotateCcwIcon} className='text-danger-foreground' size={20} />
                <Button.Label>{t('Reset App')}</Button.Label>
              </Button>
            )
          }

          return (
            <UiText variant='caption2' className='text-muted text-center'>
              {t("You'll be able to try again once the timer expires")}
            </UiText>
          )
        })()}
      </View>
    </>
  )
}
