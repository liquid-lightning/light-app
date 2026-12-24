import { BottomSheet, type BottomSheetRef } from 'heroui-native'
import { useCallback, useEffect, useRef, useState } from 'react'

import { LocalAuthForm, LocalAuthPurposes } from '@/common/LocalAuthForm'
import ResetAppSheet from '@/common/ResetAppSheet'
import { localAuthStore } from '@/store/modules/local-auth'

type ConfirmRequest = {
  // Remounts the sheet, so every request starts fresh (and prompts biometrics again).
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

  // A request mounts its own sheet, which presents itself once the form is in it (it sizes to
  // its content). A request lives until the sheet closes.
  const element = (
    <>
      {request && (
        <BottomSheet
          key={request.id}
          ref={sheetRef}
          initialDetentIndex={0}
          onDidDismiss={() => {
            settle(false)
            setRequest(null)
          }}
        >
          <BottomSheet.Content>
            <BottomSheet.Body>
              <LocalAuthForm
                purpose={LocalAuthPurposes.Confirm}
                reason={request.reason}
                onConfirmed={handleConfirmed}
                onReset={handleReset}
              />
            </BottomSheet.Body>
          </BottomSheet.Content>
        </BottomSheet>
      )}
      <ResetAppSheet isOpen={isResetOpen} onOpenChange={setIsResetOpen} />
    </>
  )

  return { confirm, element }
}
