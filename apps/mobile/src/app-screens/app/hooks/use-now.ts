import { useEffect, useState } from 'react'

/** The current time (Unix milliseconds), refreshed every `tickMs` while the caller is mounted. */
export function useNow(tickMs: number) {
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), tickMs)

    return () => clearInterval(id)
  }, [tickMs])

  return now
}
