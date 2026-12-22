import { AuthenticationType } from 'expo-local-authentication'
import { FingerprintIcon, ScanEyeIcon, ScanFaceIcon } from 'lucide-react-native'

import { localAuthStore } from '@/store/modules/local-auth'

const BIOMETRIC_ICONS = {
  [AuthenticationType.FINGERPRINT]: FingerprintIcon,
  [AuthenticationType.FACIAL_RECOGNITION]: ScanFaceIcon,
  [AuthenticationType.IRIS]: ScanEyeIcon,
}

// Product names, the same in every language.
const BIOMETRIC_LABELS = {
  [AuthenticationType.FINGERPRINT]: 'Touch ID',
  [AuthenticationType.FACIAL_RECOGNITION]: 'Face ID',
  [AuthenticationType.IRIS]: 'Iris Scan',
}

/** The device's biometric method: its icon and its name. */
export function useBiometricMethod() {
  const biometricTypes = localAuthStore.useLocalAuthStore(state => state.biometricAuthTypes)
  const biometricType = biometricTypes[0] ?? AuthenticationType.FINGERPRINT

  return { Icon: BIOMETRIC_ICONS[biometricType], label: BIOMETRIC_LABELS[biometricType] }
}
