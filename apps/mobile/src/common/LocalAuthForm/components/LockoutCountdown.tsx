import { ReactNode, useEffect, useState } from 'react'

type Props = {
  /** When the lockout ends, as a `Date.now()` timestamp. */
  deadline: number
  onFinish: () => void
  /** Renders the time left, formatted as `mm:ss`. */
  children: (time: string) => ReactNode
}

/** Ticks down to a passcode lockout's deadline, then calls `onFinish` once. */
export function LockoutCountdown({ deadline, onFinish, children }: Props) {
  const [timeLeftInSeconds, setTimeLeftInSeconds] = useState(() =>
    Math.max(0, Math.trunc((deadline - Date.now()) / 1000)),
  )

  // A ticking clock: nothing declarative owns time.
  useEffect(() => {
    const interval = setInterval(() => {
      const timeLeftMilliSec = deadline - Date.now()

      if (timeLeftMilliSec <= 0) {
        // Without this the tick keeps firing onFinish every second.
        clearInterval(interval)
        onFinish()
        return
      }

      setTimeLeftInSeconds(Math.trunc(timeLeftMilliSec / 1000))
    }, 1000)

    return () => clearInterval(interval)
  }, [deadline, onFinish])

  const minutes = String(Math.floor(timeLeftInSeconds / 60)).padStart(2, '0')
  const seconds = String(timeLeftInSeconds % 60).padStart(2, '0')

  return children(`${minutes}:${seconds}`)
}
