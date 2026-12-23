/**
 * `react-native-vision-camera` in a Storybook run (see metro.config.js): a camera a story points
 * (`cameraDouble`), so the scanner opens on a simulator, which has none, and no system prompt
 * stays over the next story.
 */
import { useEffect, useEffectEvent } from 'react'
import { View } from 'react-native'
import type { PermissionState } from 'react-native-vision-camera'
import { create } from 'zustand'

type CameraState = {
  /** Allowed, not asked for yet, or refused. */
  access: 'allowed' | 'askable' | 'refused'
  /** The text of the QR code held in view; none unless set. */
  code: string | null
}

const useCameraDouble = create<CameraState>(() => ({ access: 'allowed', code: null }))

export const cameraDouble = { useStore: useCameraDouble }

export function useCameraPermission(): PermissionState {
  const access = useCameraDouble(state => state.access)

  return {
    hasPermission: access === 'allowed',
    canRequestPermission: access === 'askable',
    requestPermission: async () => {
      useCameraDouble.setState({ access: 'allowed' })

      return true
    },
  } as PermissionState
}

// About as often as the camera reports the code it sees.
const FRAME_MS = 100

type ScannedCode = { value: string }

export const isScannedCode = (object: ScannedCode): object is ScannedCode => 'value' in object

export function useObjectOutput({
  onObjectsScanned,
}: {
  onObjectsScanned: (objects: ScannedCode[]) => void
}) {
  const code = useCameraDouble(state => state.code)
  const report = useEffectEvent(() => {
    if (code !== null) onObjectsScanned([{ value: code }])
  })

  useEffect(() => {
    const timer = setInterval(() => report(), FRAME_MS)

    return () => clearInterval(timer)
  }, [])

  return null
}

export function Camera() {
  return <View className='flex-1 bg-neutral-900' />
}
