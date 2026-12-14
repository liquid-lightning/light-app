import { router, usePreventRemove } from 'expo-router'
import { useEffect } from 'react'
import { View } from 'react-native'

import { useActiveConfirmation } from '@/app-screens/dapp-request/hooks/use-active-confirmation'
import { walletCore } from '@/core/wallet'

import { ConfirmationEntryContext } from './components/confirmation-entry'
import { PreparingRequest } from './components/PreparingRequest'
import { RequestBody } from './components/RequestBody'
import { RequestOutcome } from './components/RequestOutcome'

/**
 * The dapp confirmation on screen, by stage: preparing, under review,
 * completing an approval, and its outcome. Swiping the sheet down or going
 * back dismisses it, as Reject or Close would; the page closes once the core
 * has nothing on screen.
 */
export default function DappRequestPage() {
  const active = useActiveConfirmation()
  const isClosed = active === null

  // Leaving is turned into a dismissal: the core rejects a pending request,
  // closes an outcome, and ignores it while an approval completes. The page
  // stays until the core has nothing active, so no entry is left unanswered.
  const disablePrevention = usePreventRemove(!isClosed, () => {
    const current = walletCore.confirmations.getActive()

    if (current) walletCore.confirmations.dismiss(current.id)
  })

  // Closing follows the core's queue, an external store, not a user event.
  useEffect(() => {
    if (!isClosed) return

    disablePrevention()
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }, [isClosed, disablePrevention])

  return (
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
          <ConfirmationEntryContext
            value={{ id: active.id, isBusy: active.stage === 'completing' }}
          >
            {/* Keyed by entry: the next request starts with fresh choices. */}
            <RequestBody key={active.id} id={active.id} request={active.request} />
          </ConfirmationEntryContext>
        )
      })()}
    </View>
  )
}
