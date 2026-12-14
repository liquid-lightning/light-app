import { Button } from 'heroui-native'
import { RotateCcwIcon, ShieldOffIcon, TimerIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiIconBadge } from '@/ui/UiIconBadge'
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

  return (
    <>
      <View className='my-auto items-center py-6'>
        <UiIconBadge
          icon={isPermanentlyLocked ? ShieldOffIcon : TimerIcon}
          tone='danger'
          size={40}
          className='mb-6'
        />

        <UiText variant='headline-medium' className='text-foreground mb-2 text-center'>
          {isPermanentlyLocked ? t('App Locked') : t('Too Many Attempts')}
        </UiText>

        <UiText variant='body-medium' className='text-muted max-w-70 text-center'>
          {isPermanentlyLocked
            ? t(
                'Your app has been locked due to too many failed attempts. Reset the app to continue.',
              )
            : t('Please wait before trying again')}
        </UiText>

        {!isPermanentlyLocked && lockDeadline !== null && (
          <View className='bg-surface mt-8 items-center rounded-2xl px-8 py-5'>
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
          </View>
        )}
      </View>

      <View className='pb-2'>
        {isPermanentlyLocked && (
          <Button size='lg' variant='danger' onPress={onReset}>
            <UiLucideIcon as={RotateCcwIcon} className='text-danger-foreground' size={20} />
            <Button.Label>{t('Reset App')}</Button.Label>
          </Button>
        )}
        {!isPermanentlyLocked && (
          <UiText variant='caption2' className='text-muted text-center'>
            {t('You’ll be able to try again once the timer expires')}
          </UiText>
        )}
      </View>
    </>
  )
}
