import { Button } from 'heroui-native'
import { LockKeyholeIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useOpenWalletSession } from '@/common/use-open-wallet-session'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { localAuthStore } from '@/store/modules/local-auth'
import { cn, useAppPaddings } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import UiNumPad from '@/ui/UiNumPad'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'set-passcode' })

const PASSCODE_LENGTH = 4

type PasscodeDotProps = {
  filled: boolean
  index: number
  totalFilled: number
}

function PasscodeDot({ filled, index, totalFilled }: PasscodeDotProps) {
  const isLastFilled = filled && index === totalFilled - 1

  return (
    <View
      className={cn(
        'size-4 rounded-full border-2 transition-all',
        filled ? 'border-accent bg-accent' : 'border-muted bg-transparent',
        isLastFilled && 'scale-110',
      )}
    />
  )
}

export default function SetPasscode() {
  const { t } = useTranslation()
  const enrollPasscode = localAuthStore.useSetPasscode()
  const openWalletSession = useOpenWalletSession()

  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()

  const [passcode, setPasscode] = useState('')
  // Holds the first entry while the user re-types it. Null means we are still
  // on the first step.
  const [firstEntry, setFirstEntry] = useState<string | null>(null)
  const [hasMismatch, setHasMismatch] = useState(false)

  const isConfirming = firstEntry !== null
  const isPasscodeComplete = passcode.length === PASSCODE_LENGTH

  const submit = async () => {
    if (!isPasscodeComplete) return

    if (!isConfirming) {
      setFirstEntry(passcode)
      setPasscode('')
      return
    }

    if (passcode !== firstEntry) {
      setFirstEntry(null)
      setPasscode('')
      setHasMismatch(true)
      return
    }

    try {
      await enrollPasscode(passcode)
      openWalletSession()
    } catch (error) {
      log.error('Storing the passcode failed', error)

      void emitter.emit('error', {
        message: t('Could not save your passcode. Please try again.'),
      })
    }
  }

  const handleSetPasscode = (value: string) => {
    if (value.length > PASSCODE_LENGTH) return

    setHasMismatch(false)
    setPasscode(value)
  }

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
          {isConfirming ? t('Confirm Your Passcode') : t('Create Your Passcode')}
        </UiText>

        <UiText variant='body-small' className='text-muted text-center'>
          {isConfirming
            ? t('Re-enter your passcode to confirm')
            : t('Enter a {{length}}-digit code to secure your app', { length: PASSCODE_LENGTH })}
        </UiText>
      </View>

      {/* Passcode Dots */}
      <View className='mt-10 items-center'>
        <View className='bg-surface flex-row gap-5 rounded-2xl px-8 py-5'>
          {Array.from({ length: PASSCODE_LENGTH }).map((_, i) => (
            <PasscodeDot
              key={i}
              filled={i < passcode.length}
              index={i}
              totalFilled={passcode.length}
            />
          ))}
        </View>

        {hasMismatch ? (
          <UiText variant='caption1' className='text-danger mt-3 text-center'>
            {t('Those passcodes didn’t match. Start again.')}
          </UiText>
        ) : (
          <UiText variant='caption2' className='text-muted mt-3'>
            {t('{{entered}} of {{total}} digits entered', {
              entered: passcode.length,
              total: PASSCODE_LENGTH,
            })}
          </UiText>
        )}
      </View>

      {/* NumPad Section */}
      <View className='mt-auto'>
        <UiNumPad value={passcode} setValue={handleSetPasscode} className='mb-6' />

        <Button size='lg' onPress={submit} isDisabled={!isPasscodeComplete}>
          {!isPasscodeComplete
            ? t('Enter {{count}} more digit', { count: PASSCODE_LENGTH - passcode.length })
            : isConfirming
              ? t('Confirm Passcode')
              : t('Continue')}
        </Button>
      </View>
    </View>
  )
}
