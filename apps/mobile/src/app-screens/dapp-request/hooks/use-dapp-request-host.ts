import { router, usePathname } from 'expo-router'
import { useEffect } from 'react'

import { useActiveConfirmation } from './use-active-confirmation'

const DAPP_REQUEST_PATH = '/dapp-request'

/**
 * Opens the dapp request page whenever the core has a confirmation on screen
 * and the page is not shown. The root layout's guard removes the page once
 * nothing is active.
 */
export function useDappRequestHost() {
  const hasActive = useActiveConfirmation() !== null
  const isShown = usePathname() === DAPP_REQUEST_PATH

  // Navigation answers the core's confirmation queue, an external store: no
  // user event exists to open the page from. A tapped notification only brings
  // the app forward; this opens the page.
  useEffect(() => {
    if (hasActive && !isShown) router.push(DAPP_REQUEST_PATH)
  }, [hasActive, isShown])
}
