import { usePreventRemove } from 'expo-router'
import { View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import { useActiveConfirmation } from '@/app-screens/dapp-request/hooks/use-active-confirmation'
import { walletCore } from '@/core/wallet'

import { PreparingRequest } from './components/PreparingRequest'
import { RequestBody } from './components/RequestBody'
import { RequestOutcome } from './components/RequestOutcome'
import { ConfirmationEntryContext, confirmationEntryOf } from './confirmation-entry'

/**
 * The dapp confirmation on screen, by stage: preparing, under review,
 * completing an approval, and its outcome. Swiping the sheet down or going
 * back dismisses it, as Reject or Close would; the root layout's guard removes
 * the page once the core has nothing on screen.
 *
 * The page measures its own insets: a sheet sits below the status bar, a page
 * filling the screen under it, and the app's insets cannot tell which this is.
 */
export default function DappRequestPage() {
  const active = useActiveConfirmation()

  // Leaving is turned into a dismissal: the core rejects a pending request,
  // closes an outcome, and ignores it while an approval completes. The page
  // stays until the core has nothing active, so no entry is left unanswered.
  usePreventRemove(active !== null, () => {
    const current = walletCore.confirmations.getActive()

    if (current) walletCore.confirmations.dismiss(current.id)
  })

  return (
    <SafeAreaProvider>
      <View className='bg-background flex-1'>
        {(() => {
          if (active === null) return null
          if (active.stage === 'preparing') return <PreparingRequest />
          if (active.stage === 'outcome') {
            return (
              <RequestOutcome
                key={active.id}
                id={active.id}
                request={active.request}
                outcome={active.outcome}
              />
            )
          }

          return (
            <ConfirmationEntryContext value={confirmationEntryOf(active)}>
              {/* Keyed by entry: the next request starts with fresh choices. */}
              <RequestBody key={active.id} id={active.id} request={active.request} />
            </ConfirmationEntryContext>
          )
        })()}
      </View>
    </SafeAreaProvider>
  )
}
