import { useState } from 'react'
import { View } from 'react-native'

import { LocalAuthForm, LocalAuthPurposes } from '@/common/LocalAuthForm'
import ResetAppSheet from '@/common/ResetAppSheet'
import { useAppPaddings } from '@/theme/utils'

export default function Lockscreen() {
  const appPaddings = useAppPaddings()
  const [isResetOpen, setIsResetOpen] = useState(false)

  // The escape out of a lock, including a permanent one. It is a way around
  // the lock only because it destroys everything the lock protects: the reset
  // wipes the wallet together with local auth.
  return (
    <View
      className='bg-background flex-1'
      style={{
        // Level with the onboarding titles, which sit under a native header.
        paddingTop: appPaddings.top + 52,
        paddingBottom: appPaddings.bottom + 8,
        paddingLeft: appPaddings.left,
        paddingRight: appPaddings.right,
      }}
    >
      <LocalAuthForm purpose={LocalAuthPurposes.Unlock} onReset={() => setIsResetOpen(true)} />
      <ResetAppSheet isOpen={isResetOpen} onOpenChange={setIsResetOpen} />
    </View>
  )
}
