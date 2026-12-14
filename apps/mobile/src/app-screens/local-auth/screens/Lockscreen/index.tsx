import { useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { LocalAuthForm } from '@/common/LocalAuthForm'
import { LocalAuthPurposes } from '@/common/LocalAuthForm/purposes'
import ResetWalletDialog from '@/common/ResetWalletDialog'
import { useAppPaddings } from '@/theme/utils'

export default function Lockscreen() {
  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()
  const [isResetOpen, setIsResetOpen] = useState(false)

  // The escape out of a lock, including a permanent one. It is a way around
  // the lock only because it destroys everything the lock protects: the reset
  // wipes the wallet together with local auth.
  return (
    <View
      className='bg-background flex-1'
      style={{
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingLeft: appPaddings.left,
        paddingRight: appPaddings.right,
      }}
    >
      <LocalAuthForm purpose={LocalAuthPurposes.Unlock} onReset={() => setIsResetOpen(true)} />
      <ResetWalletDialog isOpen={isResetOpen} onOpenChange={setIsResetOpen} />
    </View>
  )
}
