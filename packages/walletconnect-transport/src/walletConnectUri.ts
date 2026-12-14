// `wc:<topic>@2?<params>` (EIP-1328, WalletConnect v2); older links may write `wc://`.
const WALLETCONNECT_V2_URI = /^wc:(?:\/\/)?[^@?/\s]+@2(?:\?\S*)?$/

/** Whether `value` is a WalletConnect v2 pairing URI: `wc:` scheme, a topic and version `@2`. */
export function isWalletConnectUri(value: string): boolean {
  return WALLETCONNECT_V2_URI.test(value)
}
