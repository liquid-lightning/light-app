import {
  type CameraOutput,
  isScannedCode,
  type ScannedObjectType,
  useObjectOutput,
} from 'react-native-vision-camera'

import type { QrCodeOutputOptions } from './use-qr-code-output'

// Stable: the object output is rebuilt whenever its types change.
const OBJECT_TYPES: ScannedObjectType[] = ['qr']

/**
 * The camera output reading QR codes on iOS: VisionCamera's object output, the system's own
 * metadata scanner. It reports no errors of its own; the camera's go to `Camera`'s `onError`.
 *
 * The ML Kit scanner the Android output uses ships no iOS Simulator binaries, and linking it
 * keeps the whole app off arm64 simulators, so `expo.autolinking.ios.exclude` in package.json
 * leaves it out of the iOS build.
 */
export function useQrCodeOutput({ onCode }: QrCodeOutputOptions): CameraOutput {
  return useObjectOutput({
    types: OBJECT_TYPES,
    onObjectsScanned: objects => {
      const value = objects.filter(isScannedCode).find(code => code.value)?.value

      if (value) onCode(value)
    },
  })
}
