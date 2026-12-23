import { Stack } from 'expo-router'
import { Platform, View } from 'react-native'

import {
  ConnectedDappsButton,
  useNativeConnectedDappsButton,
} from './components/ConnectedDappsButton'
import { ScanButton, useNativeScanButton } from './components/ScanButton'

/**
 * Home's header, right side: the connected dapps and the scanner. One screen
 * has one right toolbar, so this owns it.
 * iOS builds the items natively; Android's header items need image icons the
 * app does not ship, so there the app draws its own.
 */
export function HeaderActions() {
  if (Platform.OS === 'ios') return <NativeHeaderActions />

  return (
    <Stack.Toolbar placement='right' asChild>
      <View className='flex-row items-center gap-1'>
        <ConnectedDappsButton />
        <ScanButton />
      </View>
    </Stack.Toolbar>
  )
}

// The toolbar reads its items as data, so each element hands over its item
// rather than rendering itself.
function NativeHeaderActions() {
  const connectedDapps = useNativeConnectedDappsButton()
  const scan = useNativeScanButton()

  return (
    <Stack.Toolbar placement='right'>
      {connectedDapps}
      {scan}
    </Stack.Toolbar>
  )
}
