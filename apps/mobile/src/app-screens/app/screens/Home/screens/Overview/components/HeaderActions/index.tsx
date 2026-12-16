import { Stack } from 'expo-router'
import { Platform, View } from 'react-native'

import {
  ConnectedDappsButton,
  useNativeConnectedDappsButton,
} from './components/ConnectedDappsButton'
import { NetworkSwitcher, useNativeNetworkSwitcher } from './components/NetworkSwitcher'
import { ScanButton, useNativeScanButton } from './components/ScanButton'

/**
 * Home's header, right side: the network, the connected dapps and the
 * WalletConnect scanner. One screen has one right toolbar, so this owns it.
 * iOS builds the items natively; Android's header items need image icons the
 * app does not ship, so there the app draws its own.
 */
export function HeaderActions() {
  if (Platform.OS === 'ios') return <NativeHeaderActions />

  return (
    <Stack.Toolbar placement='right' asChild>
      <View className='flex-row items-center gap-1'>
        <NetworkSwitcher />
        <ConnectedDappsButton />
        <ScanButton />
      </View>
    </Stack.Toolbar>
  )
}

// The toolbar reads its items as data, so each element hands over its item
// rather than rendering itself.
function NativeHeaderActions() {
  const network = useNativeNetworkSwitcher()
  const connectedDapps = useNativeConnectedDappsButton()
  const scan = useNativeScanButton()

  return (
    <Stack.Toolbar placement='right'>
      {network}
      {connectedDapps}
      {scan}
    </Stack.Toolbar>
  )
}
