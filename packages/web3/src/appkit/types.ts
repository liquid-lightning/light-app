import type { AppKit } from '@reown/appkit'

/** CAIP-2 namespaces AppKit connectors are provided for. */
export type AppKitNamespace = 'eip155' | 'solana' | 'bip122'

/** The part of the AppKit instance a connector depends on. */
export type AppKitClient = Pick<
  AppKit,
  | 'close'
  | 'disconnect'
  | 'getAccount'
  | 'getCaipNetwork'
  | 'getCaipNetworks'
  | 'getProvider'
  | 'getProviderType'
  | 'open'
  | 'ready'
  | 'subscribeAccount'
  | 'subscribeCaipNetworkChange'
  | 'subscribeState'
  | 'switchNetwork'
>
