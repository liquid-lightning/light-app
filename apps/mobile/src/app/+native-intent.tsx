import { isWalletConnectUri } from '@repo/walletconnect-transport'

import { walletConnectStore } from '@/store/modules/walletconnect'

// A dapp opens the wallet with its raw `wc:` URI or wraps it in our scheme
// (`lightspear://wc?uri=<wc: URI>`). The pairing starts here, where the link
// arrives: the pairing screen sits behind local auth, and a link opened while
// the wallet is locked must not wait for it (the dapp's proposal waits in the
// core until the unlock). The screen then shows the progress, or the link as
// invalid.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  const uri = linkedWalletConnectUri(path)
  if (uri === null) return path

  if (isWalletConnectUri(uri)) walletConnectStore.pair(uri)

  return `/connect-dapp?uri=${encodeURIComponent(uri)}`
}

/** The `wc:` URI a link carries, `''` for an unreadable one, `null` for other links. */
function linkedWalletConnectUri(path: string) {
  if (path.startsWith('wc:')) return path

  // The path may still carry our scheme, or be reduced to `/wc?…`.
  const queryStart = path.indexOf('?')
  const location = (queryStart === -1 ? path : path.slice(0, queryStart))
    .replace(/^[a-z][a-z0-9+.-]*:\/\//iu, '')
    .replace(/^\/+|\/+$/gu, '')

  if (location !== 'wc') return null

  // Everything after `uri=`: an unencoded `wc:` URI carries its own `?` and `&`.
  const query = queryStart === -1 ? '' : path.slice(queryStart + 1)
  const encoded = /(?:^|&)uri=(.*)$/su.exec(query)?.[1] ?? ''

  try {
    return decodeURIComponent(encoded)
  } catch {
    // A malformed encoding reaches the screen as an invalid link.
    return ''
  }
}
