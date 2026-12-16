import { isWalletConnectUri } from '@repo/walletconnect-transport'
import * as Linking from 'expo-linking'

import { logger } from '@/core/logging'
import { walletConnectStore } from '@/store/modules/walletconnect'

const log = logger.child({ module: 'native-intent' })

/** The path our scheme's WalletConnect links use: `<scheme>://wc?uri=<wc: URI>`. */
const WALLETCONNECT_LINK_PATH = 'wc'

// A dapp opens the wallet with its raw `wc:` URI or, by WalletConnect mobile
// linking, wraps it in our scheme (`lightspear://wc?uri=<encoded wc: URI>`). The pairing starts here, where the link
// arrives: the pairing screen sits behind local auth, and a link opened while
// the wallet is locked must not wait for it (the dapp's proposal waits in the
// core until the unlock). The screen then shows the progress, or the link as
// invalid. Never throws: a throw here can crash the app on launch.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    const uri = linkedWalletConnectUri(path)
    if (uri === null) return path

    // A link that is not a pairing URI opens the screen to say so.
    if (isWalletConnectUri(uri)) walletConnectStore.pair(uri)
    else walletConnectStore.forgetPairing()

    return `/connect-dapp?uri=${encodeURIComponent(uri)}`
  } catch (error) {
    log.error('Reading an incoming link failed', error)
    return '/'
  }
}

/** The `wc:` URI a link carries, `''` for an unreadable one, `null` for other links. */
function linkedWalletConnectUri(path: string) {
  // A bare `wc:` link is the URI itself.
  if (isWalletConnectUri(path)) return path

  // The path may still carry our scheme, or be reduced to `/wc?…`.
  const { hostname, path: linkPath, queryParams } = Linking.parse(path)
  const location = [hostname, linkPath]
    .filter(part => part !== null && part !== '')
    .join('/')
    .replace(/^\/+|\/+$/gu, '')

  if (location !== WALLETCONNECT_LINK_PATH) return null

  const uri = queryParams?.uri

  return typeof uri === 'string' ? uri : ''
}
