import { AuthenticationType } from 'expo-local-authentication'
import { Button } from 'heroui-native'
import {
  AlertTriangleIcon,
  FingerprintIcon,
  LockKeyholeIcon,
  RotateCcwIcon,
  ScanFaceIcon,
  ShieldOffIcon,
  TimerIcon,
} from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import ResetWalletDialog from '@/common/ResetWalletDialog'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import {
  BiometricStatuses,
  localAuthStore,
  MAX_ATTEMPTS,
  PasscodeStatuses,
} from '@/store/modules/local-auth'
import { cn, useAppPaddings } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiIconBadge } from '@/ui/UiIconBadge'
import UiNumPad from '@/ui/UiNumPad'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'lockscreen' })

const PASSCODE_LENGTH = 4

type PasscodeDotProps = {
  filled: boolean
  hasError: boolean
}

function PasscodeDot({ filled, hasError }: PasscodeDotProps) {
  return (
    <View
      className={cn(
        'size-4 rounded-full border-2 transition-all',
        hasError && 'border-danger bg-danger',
        !hasError && filled && 'border-accent bg-accent',
        !hasError && !filled && 'border-muted bg-transparent',
      )}
    />
  )
}

const useUnlockWithBiometrics = () => {
  const tryUnlockWithBiometrics = localAuthStore.useTryUnlockWithBiometrics()

  const [isAttemptFailed, setIsAttemptFailed] = useState(false)

  const unlockWithBiometrics = useCallback(async () => {
    setIsAttemptFailed(false)
    try {
      const unlockStatus = await tryUnlockWithBiometrics()

      if (unlockStatus) {
        return
      }

      setIsAttemptFailed(true)
    } catch (error) {
      log.error('Biometric unlock failed', error)
      setIsAttemptFailed(true)
    }
  }, [tryUnlockWithBiometrics])

  return {
    unlockWithBiometrics,
    isAttemptFailed,
  }
}

export default function Lockscreen() {
  const [isResetOpen, setIsResetOpen] = useState(false)

  // The escape out of a lock, including a permanent one. It is a way around
  // the lock only because it destroys everything the lock protects: the reset
  // wipes the wallet together with local auth.
  const openReset = useCallback(() => setIsResetOpen(true), [])

  return (
    <>
      <LockscreenContent onReset={openReset} />
      <ResetWalletDialog isOpen={isResetOpen} onOpenChange={setIsResetOpen} />
    </>
  )
}

type LockscreenContentProps = {
  onReset: () => void
}

function LockscreenContent({ onReset }: LockscreenContentProps) {
  const { t } = useTranslation()
  const biometricStatus = localAuthStore.useLocalAuthStore(state => state.biometricStatus)
  const passcodeStatus = localAuthStore.useLocalAuthStore(state => state.passcodeStatus)
  const attemptsLeft = localAuthStore.useLocalAuthStore(state => state.attemptsLeft)
  const lockDeadline = localAuthStore.useLocalAuthStore(state => state.lockDeadline)
  const isPermanentlyLocked = localAuthStore.useLocalAuthStore(state => state.isPermanentlyLocked)
  const checkLockDeadline = localAuthStore.useCheckLockDeadline()
  const tryUnlockWithPasscode = localAuthStore.useTryUnlockWithPasscode()

  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()

  const [passcode, setPasscode] = useState('')
  const [usePasscodeFallback, setUsePasscodeFallback] = useState(false)
  const [hasError, setHasError] = useState(false)

  const { unlockWithBiometrics } = useUnlockWithBiometrics()

  const submit = useCallback(
    async (value: string) => {
      if (!value) return

      try {
        if (await tryUnlockWithPasscode(value)) {
          return
        }
      } catch (error) {
        // A missing or unreadable stored passcode is a broken invariant, not a
        // wrong entry — it must not consume one of the user's attempts.
        log.error('Verifying the stored passcode failed', error)

        void emitter.emit('error', {
          message: t('Your passcode could not be verified. Reset the app to set it up again.'),
        })

        setPasscode('')
        return
      }

      setHasError(true)
      setTimeout(() => {
        setPasscode('')
        setHasError(false)
      }, 500)
    },
    [t, tryUnlockWithPasscode],
  )

  const handleSetPasscode = useCallback(
    async (value: string) => {
      if (value.length > PASSCODE_LENGTH) return

      setPasscode(value)

      if (value.length === PASSCODE_LENGTH) {
        await submit(value)
      }
    },
    [submit],
  )

  const handleFallbackToPasscode = useCallback(() => {
    setUsePasscodeFallback(true)
  }, [])

  const handleRetryBiometrics = useCallback(() => {
    setUsePasscodeFallback(false)
    void unlockWithBiometrics()
  }, [unlockWithBiometrics])

  // Biometrics can be the only factor now, so the passcode screen is only
  // reachable when a passcode actually exists to verify against.
  const hasPasscodeFallback = passcodeStatus === PasscodeStatuses.Enabled
  const showBiometricsOption = usePasscodeFallback && biometricStatus === BiometricStatuses.Enabled

  // Permanent lock — only "Reset App" is available
  if (isPermanentlyLocked) {
    return (
      <LockedScreen
        isPermanentlyLocked
        lockDeadline={null}
        onReset={onReset}
        onLockExpired={checkLockDeadline}
      />
    )
  }

  // Timed lock — show countdown, wait for deadline to pass
  if (lockDeadline !== null) {
    return (
      <LockedScreen
        isPermanentlyLocked={false}
        lockDeadline={lockDeadline}
        onReset={onReset}
        onLockExpired={checkLockDeadline}
      />
    )
  }

  // Biometrics Lock Screen
  if (
    biometricStatus === BiometricStatuses.Enabled &&
    (!usePasscodeFallback || !hasPasscodeFallback)
  ) {
    return (
      <BiometricsLockScreen
        canUsePasscode={hasPasscodeFallback}
        onFallbackToPasscode={handleFallbackToPasscode}
        onReset={onReset}
      />
    )
  }

  // Passcode Lock Screen
  return (
    <View
      style={{
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingLeft: appPaddings.left,
        paddingRight: appPaddings.right,
      }}
      className='bg-background flex-1'
    >
      {/* Header Section */}
      <View className='mt-8 items-center'>
        <View className='bg-accent/10 mb-5 rounded-2xl p-4'>
          <UiLucideIcon as={LockKeyholeIcon} className='text-accent' size={28} />
        </View>

        <UiText variant='headline-small' className='text-foreground mb-2 text-center'>
          {t('Welcome Back')}
        </UiText>

        <UiText variant='body-small' className='text-muted text-center'>
          {t('Enter your passcode to unlock')}
        </UiText>
      </View>

      {/* Passcode Dots */}
      <View className='mt-8 items-center'>
        <View className='bg-surface flex-row gap-5 rounded-2xl px-8 py-5'>
          {Array.from({ length: PASSCODE_LENGTH }).map((_, i) => (
            <PasscodeDot key={i} filled={i < passcode.length} hasError={hasError} />
          ))}
        </View>

        {attemptsLeft < MAX_ATTEMPTS && (
          <View className='bg-danger/10 mt-4 flex-row items-center gap-2 rounded-xl px-4 py-2'>
            <UiLucideIcon as={AlertTriangleIcon} className='text-danger' size={16} />
            <UiText variant='caption1' className='text-danger'>
              {t('{{count}} attempt remaining', { count: attemptsLeft })}
            </UiText>
          </View>
        )}
      </View>

      {/* NumPad Section */}
      <View className='mt-auto'>
        <UiNumPad
          value={passcode}
          setValue={handleSetPasscode}
          className='mb-6'
          extra={
            showBiometricsOption ? <BiometricButton onPress={handleRetryBiometrics} /> : undefined
          }
        />

        <Pressable onPress={onReset} className='flex-row items-center justify-center gap-2 py-3'>
          <UiLucideIcon as={RotateCcwIcon} className='text-muted' size={18} />
          <UiText variant='button-small' className='text-muted'>
            {t('Forgot passcode? Reset app')}
          </UiText>
        </Pressable>
      </View>
    </View>
  )
}

type BiometricButtonProps = {
  onPress: () => void
}

function BiometricButton({ onPress }: BiometricButtonProps) {
  const biometricTypes = localAuthStore.useLocalAuthStore(state => state.biometricAuthTypes)
  const biometricType = biometricTypes[0] ?? AuthenticationType.FINGERPRINT

  const Icon = {
    [AuthenticationType.FINGERPRINT]: FingerprintIcon,
    [AuthenticationType.FACIAL_RECOGNITION]: ScanFaceIcon,
    [AuthenticationType.IRIS]: ScanFaceIcon,
  }[biometricType]

  return (
    <Pressable onPress={onPress} className='flex-center'>
      <UiLucideIcon as={Icon} className='text-accent' size={24} />
    </Pressable>
  )
}

type BiometricsLockScreenProps = {
  canUsePasscode: boolean
  onFallbackToPasscode: () => void
  onReset: () => void
}

function BiometricsLockScreen({
  canUsePasscode,
  onFallbackToPasscode,
  onReset,
}: BiometricsLockScreenProps) {
  const { t } = useTranslation()
  const { isAttemptFailed, unlockWithBiometrics } = useUnlockWithBiometrics()
  const biometricTypes = localAuthStore.useLocalAuthStore(state => state.biometricAuthTypes)
  const biometricType = biometricTypes[0] ?? AuthenticationType.FINGERPRINT

  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()

  const didPrompt = useRef(false)
  useEffect(() => {
    if (didPrompt.current) return
    didPrompt.current = true
    void unlockWithBiometrics()
  }, [unlockWithBiometrics])

  const BiometricIcon = {
    [AuthenticationType.FINGERPRINT]: FingerprintIcon,
    [AuthenticationType.FACIAL_RECOGNITION]: ScanFaceIcon,
    [AuthenticationType.IRIS]: ScanFaceIcon,
  }[biometricType]

  const biometricLabel = {
    [AuthenticationType.FINGERPRINT]: 'Touch ID',
    [AuthenticationType.FACIAL_RECOGNITION]: 'Face ID',
    [AuthenticationType.IRIS]: 'Iris Scan',
  }[biometricType]

  return (
    <View
      style={{
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingLeft: appPaddings.left,
        paddingRight: appPaddings.right,
      }}
      className='bg-background flex-1'
    >
      {/* Main Content */}
      <View className='my-auto items-center'>
        <Pressable onPress={unlockWithBiometrics} className='bg-accent/10 mb-6 rounded-3xl p-6'>
          <UiLucideIcon as={BiometricIcon} className='text-accent' size={56} />
        </Pressable>

        <UiText variant='headline-medium' className='text-foreground mb-2 text-center'>
          {t('Welcome Back')}
        </UiText>

        <UiText variant='body-medium' className='text-muted text-center'>
          {t('Tap to unlock with {{method}}', { method: biometricLabel })}
        </UiText>

        {isAttemptFailed && (
          <View className='bg-danger/10 mt-6 flex-row items-center gap-2 rounded-xl px-4 py-3'>
            <UiLucideIcon as={AlertTriangleIcon} className='text-danger' size={18} />
            <UiText variant='body-small' className='text-danger'>
              {t('Authentication failed. Try again.')}
            </UiText>
          </View>
        )}
      </View>

      {/* Bottom Actions */}
      <View className='pb-2'>
        {isAttemptFailed ? (
          <View className='gap-3'>
            <Button size='lg' onPress={unlockWithBiometrics}>
              {t('Try Again')}
            </Button>
            {canUsePasscode && (
              <Button size='lg' variant='secondary' onPress={onFallbackToPasscode}>
                {t('Use Passcode Instead')}
              </Button>
            )}
          </View>
        ) : (
          canUsePasscode && (
            <Pressable onPress={onFallbackToPasscode} className='py-3'>
              <UiText variant='button-small' className='text-muted text-center'>
                {t('Use Passcode Instead')}
              </UiText>
            </Pressable>
          )
        )}

        <Pressable onPress={onReset} className='flex-row items-center justify-center gap-2 py-3'>
          <UiLucideIcon as={RotateCcwIcon} className='text-muted' size={18} />
          <UiText variant='button-small' className='text-muted'>
            {t('Can’t authenticate? Reset app')}
          </UiText>
        </Pressable>
      </View>
    </View>
  )
}

type LockedScreenProps = {
  isPermanentlyLocked: boolean
  lockDeadline: number | null
  onReset: () => void
  onLockExpired: () => void
}

function LockedScreen({
  isPermanentlyLocked,
  lockDeadline,
  onReset,
  onLockExpired,
}: LockedScreenProps) {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()

  return (
    <View
      style={{
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingLeft: appPaddings.left,
        paddingRight: appPaddings.right,
      }}
      className='bg-background flex-1'
    >
      {/* Main Content */}
      <View className='my-auto items-center'>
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
            <Countdown key={lockDeadline} deadline={lockDeadline} onFinish={onLockExpired} />
          </View>
        )}
      </View>

      {/* Bottom Actions */}
      <View className='pb-2'>
        {isPermanentlyLocked ? (
          <Button size='lg' variant='danger' onPress={onReset}>
            <View className='flex-row items-center gap-2'>
              <UiLucideIcon as={RotateCcwIcon} className='text-danger-foreground' size={20} />
              <UiText className='text-danger-foreground'>{t('Reset App')}</UiText>
            </View>
          </Button>
        ) : (
          <UiText variant='caption2' className='text-muted text-center'>
            {t('You’ll be able to try again once the timer expires')}
          </UiText>
        )}
      </View>
    </View>
  )
}

type CountdownProps = {
  deadline: number
  onFinish: () => void
}

function Countdown({ deadline, onFinish }: CountdownProps) {
  const [timeLeftInSeconds, setTimeLeftInSeconds] = useState(() =>
    Math.max(0, Math.trunc((deadline - Date.now()) / 1000)),
  )

  useEffect(() => {
    const interval = setInterval(() => {
      const timeLeftMilliSec = deadline - Date.now()

      if (timeLeftMilliSec <= 0) {
        // Without this the tick keeps firing onFinish every second.
        clearInterval(interval)
        onFinish()
        return
      }

      setTimeLeftInSeconds(Math.trunc(timeLeftMilliSec / 1000))
    }, 1000)

    return () => clearInterval(interval)
  }, [deadline, onFinish])

  const minutes = Math.floor(timeLeftInSeconds / 60)
  const seconds = timeLeftInSeconds % 60

  return (
    <UiText variant='display-small' className='text-foreground font-mono'>
      {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
    </UiText>
  )
}
