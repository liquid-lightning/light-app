import { BottomSheet, type BottomSheetRef } from 'heroui-native'
import { useCallback, useEffect, useRef, useState } from 'react'

import { LocalAuthForm } from '@/common/LocalAuthForm'
import { LocalAuthPurposes } from '@/common/LocalAuthForm/purposes'
import ResetWalletDialog from '@/common/ResetWalletDialog'
import { logger } from '@/core/logging'
import { localAuthStore } from '@/store/modules/local-auth'

const log = logger.child({ module: 'confirm-local-auth' })

type ConfirmRequest = {
  // Remounts the form, so every request starts fresh (and prompts biometrics again).
  id: number
  reason: string
}

/**
 * Confirms it's the user before a sensitive action, the mobile counterpart of
 * re-entering the wallet password. It opens the local auth form in a sheet,
 * which offers whichever methods the user enabled; confirming never locks or
 * unlocks the app.
 *
 * `confirm` resolves with the outcome, so the action awaits it in its own
 * handler: `if (!(await confirm(reason))) return`. The sheet comes back as
 * `element` for the caller to render, which keeps it in that screen's tree and
 * lifetime: no app-wide host or event bus has to route the answer back.
 */
export function useConfirmLocalAuth() {
  const sheetRef = useRef<BottomSheetRef>(null)
  const resolveRef = useRef<((isConfirmed: boolean) => void) | null>(null)
  const [request, setRequest] = useState<ConfirmRequest | null>(null)
  const [isResetOpen, setIsResetOpen] = useState(false)
  const checkLockDeadline = localAuthStore.useCheckLockDeadline()

  // Answers the pending request once; later answers find nothing to resolve.
  const settle = useCallback((isConfirmed: boolean) => {
    const resolve = resolveRef.current
    resolveRef.current = null
    resolve?.(isConfirmed)
  }, [])

  // The sheet sizes itself to its content, so it opens only once the form for
  // this request is rendered into it. A request lives until the sheet closes.
  useEffect(() => {
    if (!request) return

    sheetRef.current?.present().catch((error: unknown) => {
      // Nothing was shown, so nothing can be confirmed.
      log.error('Presenting the confirmation sheet failed', error)
      settle(false)
      setRequest(null)
    })
  }, [request, settle])

  // The screen can go away with the sheet open (a lock removes the app's
  // screens): the waiting action is answered `false` instead of left pending.
  useEffect(() => () => settle(false), [settle])

  const confirm = (reason: string) =>
    new Promise<boolean>(resolve => {
      // A request left unanswered is superseded, never confirmed.
      settle(false)
      checkLockDeadline()
      resolveRef.current = resolve
      setRequest(previous => ({ id: (previous?.id ?? 0) + 1, reason }))
    })

  // The answer goes out before the sheet closes: its dismissal answers `false`.
  const handleConfirmed = () => {
    settle(true)
    void sheetRef.current?.dismiss()
  }

  // A permanent lockout leaves only the reset, as on the lockscreen.
  const handleReset = () => {
    settle(false)
    void sheetRef.current?.dismiss()
    setIsResetOpen(true)
  }

  const element = (
    <>
      <BottomSheet
        ref={sheetRef}
        onDidDismiss={() => {
          settle(false)
          setRequest(null)
        }}
      >
        <BottomSheet.Content>
          {request && (
            <BottomSheet.Body>
              <LocalAuthForm
                key={request.id}
                purpose={LocalAuthPurposes.Confirm}
                reason={request.reason}
                onConfirmed={handleConfirmed}
                onReset={handleReset}
              />
            </BottomSheet.Body>
          )}
        </BottomSheet.Content>
      </BottomSheet>
      <ResetWalletDialog isOpen={isResetOpen} onOpenChange={setIsResetOpen} />
    </>
  )

  return { confirm, element }
}
