import { useEffect, useState } from 'react'

const TICK_MS = 30_000

/** The current time, refreshed every 30 seconds so relative times stay current. */
export function useNow() {
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), TICK_MS)

    return () => clearInterval(id)
  }, [])

  return now
}
