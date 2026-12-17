import type { CameraOutput } from 'react-native-vision-camera'
import {
  type TargetBarcodeFormat,
  useBarcodeScannerOutput,
} from 'react-native-vision-camera-barcode-scanner'

export type QrCodeOutputOptions = {
  /** The text of a QR code in view; called for every frame that decodes one. */
  onCode: (value: string) => void
  onError: (error: Error) => void
}

// Stable: the scanner output is rebuilt whenever its formats change.
const BARCODE_FORMATS: TargetBarcodeFormat[] = ['qr-code']

/**
 * The camera output reading QR codes. On Android it is the ML Kit barcode scanner; iOS has its
 * own (`use-qr-code-output.ios.ts`), since ML Kit ships no iOS Simulator binaries.
 */
export function useQrCodeOutput({ onCode, onError }: QrCodeOutputOptions): CameraOutput {
  return useBarcodeScannerOutput({
    barcodeFormats: BARCODE_FORMATS,
    onBarcodeScanned: barcodes => {
      const value = barcodes.find(barcode => barcode.rawValue)?.rawValue

      if (value) onCode(value)
    },
    onError,
  })
}
