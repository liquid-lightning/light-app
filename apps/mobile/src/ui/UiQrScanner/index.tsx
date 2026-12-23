import * as Slot from '@rn-primitives/slot'
import { StatusBar } from 'expo-status-bar'
import { Button, CloseButton } from 'heroui-native'
import { ScanLineIcon } from 'lucide-react-native'
import { type ReactElement, type ReactNode, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState, Linking, Modal, StyleSheet, View } from 'react-native'
import { Camera, type PermissionState, useCameraPermission } from 'react-native-vision-camera'
import { ScopedTheme } from 'uniwind'

import { cn, useAppPaddings } from '@/theme/utils'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { createCodeGate } from './code-gate'
import { useQrCodeOutput } from './hooks/use-qr-code-output'

const subscribeToAppState = (onChange: () => void) => {
  const subscription = AppState.addEventListener('change', onChange)
  return () => subscription.remove()
}

const isAppStateActive = () => AppState.currentState === 'active'

type Props = {
  /** The caller's `useCameraPermission()`, so a request it makes shows here. */
  permission: PermissionState
  /** Whether the camera may run; it also pauses while the app is in the background. */
  isActive: boolean
  /** The camera runs on, its codes ignored: the caller still works on the last one. */
  isPaused?: boolean
  /** A QR code's text, once while it stays in view; one shown again is reported again. */
  onScan: (value: string) => void
  /**
   * A failure the scanner shows in its place, or one of the permission request
   * or the way to the settings; the caller records it.
   */
  onError: (error: unknown) => void
  /** Drawn over the live preview only, such as a hint; the caller places it. */
  children?: ReactNode
  className?: string
}

/** A QR scanner filling its container, or the camera permission or failure state in its place. */
function QrScanner({
  permission,
  isActive,
  isPaused,
  onScan,
  onError,
  children,
  className,
}: Props) {
  return (
    <View className={cn('overflow-hidden', className)}>
      {(() => {
        if (permission.hasPermission) {
          return (
            <CameraScanner
              isActive={isActive}
              isPaused={isPaused}
              onScan={onScan}
              onError={onError}
            >
              {children}
            </CameraScanner>
          )
        }

        if (permission.canRequestPermission) {
          return (
            <CameraAccessRequest
              requestPermission={permission.requestPermission}
              onError={onError}
            />
          )
        }

        return <CameraAccessOff onError={onError} />
      })()}
    </View>
  )
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <View className='flex-1 justify-center px-4'>
      <UiEmpty>{children}</UiEmpty>
    </View>
  )
}

function CameraAccessRequest({
  requestPermission,
  onError,
}: Pick<Props, 'onError'> & {
  requestPermission: PermissionState['requestPermission']
}) {
  const { t } = useTranslation()

  const request = () => {
    requestPermission().catch(onError)
  }

  return (
    <Notice>
      <UiEmptyHeader>
        <UiEmptyTitle>{t('Scan QR codes with the camera')}</UiEmptyTitle>
      </UiEmptyHeader>
      <Button onPress={request}>{t('Allow camera')}</Button>
    </Notice>
  )
}

function CameraAccessOff({ onError }: Pick<Props, 'onError'>) {
  const { t } = useTranslation()

  const openSettings = () => {
    Linking.openSettings().catch(onError)
  }

  return (
    <Notice>
      <UiEmptyHeader>
        <UiEmptyTitle>{t('Camera access is off')}</UiEmptyTitle>
        <UiEmptyDescription>
          {t('Allow camera access in Settings to scan QR codes.')}
        </UiEmptyDescription>
      </UiEmptyHeader>
      <Button onPress={openSettings}>{t('Open Settings')}</Button>
    </Notice>
  )
}

type CameraScannerProps = Pick<Props, 'isActive' | 'isPaused' | 'onScan' | 'onError' | 'children'>

function CameraScanner({
  isActive,
  isPaused = false,
  onScan,
  onError,
  children,
}: CameraScannerProps) {
  const { t } = useTranslation()
  const isAppActive = useSyncExternalStore(subscribeToAppState, isAppStateActive)
  const [hasFailed, setHasFailed] = useState(false)
  const [gate] = useState(createCodeGate)

  const fail = (error: Error) => {
    onError(error)
    setHasFailed(true)
  }

  const output = useQrCodeOutput({
    onCode: value => {
      // Frames already in flight when the camera pauses are dropped.
      if (gate.passes(value, Date.now(), !isActive || isPaused)) onScan(value)
    },
    onError: fail,
  })

  if (hasFailed) {
    return (
      <Notice>
        <UiEmptyHeader>
          <UiEmptyTitle>{t("Couldn't start the camera.")}</UiEmptyTitle>
        </UiEmptyHeader>
      </Notice>
    )
  }

  return (
    <View className='flex-1'>
      <Camera
        style={StyleSheet.absoluteFill}
        isActive={isActive && isAppActive}
        device='back'
        outputs={[output]}
        onError={fail}
      />
      {children}
    </View>
  )
}

// The square the code is held in.
const FRAME_SIZE = 260

type ScreenProps = Pick<Props, 'permission' | 'isActive' | 'isPaused' | 'onScan' | 'onError'> & {
  onClose: () => void
  /** What the scanner takes, under its title. */
  hint?: string
  /** At the bottom, over the camera or the permission state: what else there is to do. */
  children?: ReactNode
}

/**
 * A scanner filling the screen: the camera with a frame to hold the code in, or the camera's
 * permission state. Over the camera everything reads in the dark theme.
 */
function ScannerScreen({
  permission,
  isActive,
  isPaused,
  onScan,
  onError,
  onClose,
  hint,
  children,
}: ScreenProps) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()

  const content = (
    <View className='bg-background flex-1'>
      <QrScanner
        permission={permission}
        isActive={isActive}
        isPaused={isPaused}
        onScan={onScan}
        onError={onError}
        className='flex-1'
      >
        <View
          className='absolute inset-0 items-center justify-center gap-5 px-8'
          pointerEvents='none'
        >
          <View
            className='border-foreground rounded-[40px] border-2'
            style={{ width: FRAME_SIZE, height: FRAME_SIZE, borderCurve: 'continuous' }}
          />
          <View className='items-center gap-1'>
            <UiText variant='title-medium'>{t('Scan a QR code')}</UiText>
            {hint !== undefined && (
              <UiText variant='body-medium' className='text-center'>
                {hint}
              </UiText>
            )}
          </View>
        </View>
      </QrScanner>
      <View
        className='absolute inset-x-0 top-0 flex-row items-center'
        style={{
          paddingTop: appPaddings.top + 8,
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
        }}
      >
        <CloseButton accessibilityLabel={t('Close')} onPress={onClose} />
      </View>
      {children !== undefined && (
        <View
          className='absolute inset-x-0 bottom-0 gap-3'
          style={{
            paddingBottom: appPaddings.bottom + 12,
            paddingLeft: appPaddings.left,
            paddingRight: appPaddings.right,
          }}
        >
          {children}
        </View>
      )}
    </View>
  )

  if (!permission.hasPermission) return content

  return (
    <ScopedTheme theme='dark'>
      <StatusBar style='light' />
      {content}
    </ScopedTheme>
  )
}

type ScanButtonProps = {
  isDisabled: boolean
  /** The first QR code's text; the scanner has closed by then. */
  onScan: (value: string) => void
  /** A failure of the camera or its permission request; the caller records it. */
  onError: (error: unknown) => void
} & (
  | { asChild?: false; children?: never }
  /** The caller's own heroui `Button` opens the scanner instead of the icon. */
  | { asChild: true; children: ReactElement }
)

/** A button opening a full-screen QR scanner, asking for the camera first when it can. */
function ScanButton({ isDisabled, onScan, onError, asChild, children }: ScanButtonProps) {
  const { t } = useTranslation()
  const permission = useCameraPermission()
  const [isOpen, setIsOpen] = useState(false)

  const open = async () => {
    if (permission.canRequestPermission) {
      try {
        await permission.requestPermission()
      } catch (error) {
        onError(error)
      }
    }

    setIsOpen(true)
  }

  const close = () => setIsOpen(false)

  const scan = (value: string) => {
    setIsOpen(false)
    onScan(value)
  }

  return (
    <>
      {(() => {
        if (asChild) {
          return (
            <Slot.Slot<typeof Button> isDisabled={isDisabled} onPress={() => void open()}>
              {children}
            </Slot.Slot>
          )
        }

        return (
          <Button
            variant='ghost'
            size='sm'
            isIconOnly
            isDisabled={isDisabled}
            accessibilityLabel={t('Scan QR code')}
            onPress={() => void open()}
          >
            <UiLucideIcon as={ScanLineIcon} size={20} className='text-foreground' />
          </Button>
        )
      })()}
      <Modal
        visible={isOpen}
        animationType='slide'
        presentationStyle='fullScreen'
        onRequestClose={close}
      >
        {/* Unmounted on close, so the camera stops with the modal. */}
        {isOpen && (
          <ScannerScreen
            permission={permission}
            isActive
            onScan={scan}
            onError={onError}
            onClose={close}
          />
        )}
      </Modal>
    </>
  )
}

export const UiQrScanner = { Button: ScanButton, Screen: ScannerScreen }
