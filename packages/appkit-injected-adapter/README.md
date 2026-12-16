# @repo/appkit-injected-adapter

A [Reown AppKit](https://reown.com/appkit) adapter for a namespace whose wallets speak CAIP-25
(session authorization) + CAIP-27 (method invocation), over WalletConnect and as **injected
extensions**. It ships a ready-to-use **Liquid** preset on top of an agnostic, fully-configurable
core. The Liquid method contract is `@repo/wallet-rpc`, the one Lightspear serves.

An injected extension does not expose raw chain RPC methods on the page. A dapp authorizes a session
with `wallet_createSession`, then invokes every method through `wallet_invokeMethod`, scoped to a
chain (`caip25.ts`). This package wraps that envelope and plugs it into AppKit as injected
connectors. Over WalletConnect the same methods go as plain per-chain requests.

## Liquid: zero config

The preset carries every default: the method set of `@repo/wallet-rpc`, its notifications and ecdsa
signMessage. It lists no injected extension, so AppKit offers WalletConnect alone. The networks ship
with it:

```ts
import { createAppKit } from '@reown/appkit/react'
import { LiquidAdapter, liquidNetworks } from '@repo/appkit-injected-adapter'

createAppKit({
  adapters: [new LiquidAdapter()],
  networks: liquidNetworks,
  projectId: 'YOUR_PROJECT_ID',
})
```

Override any default by passing options, e.g. `new LiquidAdapter({ wallets: [JETTY_WALLET] })`.

## Adding an injected extension

An extension is one `InjectedWallet`: its connector identity, where its provider lives on the page
and the scoped property that carries its method policy. Jetty, for one:

```ts
import type { InjectedWallet, RawInjectedProvider } from '@repo/appkit-injected-adapter'

declare global {
  interface Window {
    jetty?: RawInjectedProvider
  }
}

export const JETTY_WALLET: InjectedWallet = {
  connector: { id: 'jetty', name: 'Jetty Wallet', rdns: 'com.jettywallet' },
  getProvider: () => window.jetty,
  methodPolicyProperty: 'jetty_methodPolicy',
}
```

List it in the preset's `wallets` (or pass it as above) and AppKit shows it next to WalletConnect.

## One adapter per namespace

AppKit keeps one adapter per chain namespace; registering a second `bip122` adapter replaces the
first. Every injected wallet of a namespace is therefore a connector of the same adapter, listed in
`wallets`. One of them is connected at a time.

## Accounts are ids, not addresses

AppKit calls each connected account's id its `address` (`useAppKitAccount().address`, `caipAddress`).
For Liquid that value is the wallet's account id, which names a descriptor wallet and is not a Liquid
address. Read addresses with `getAddress` (by index) or from `getUTXOs`, and sign messages with one of
those. AppKit's own signing (SIWX, ENS) signs as the account id, so the Liquid preset refuses that up
front; invoke the wallet's `signMessage` directly instead.

## What AppKit's own features do

- **Balance.** AppKit shows the wallet's balance only when the session lets `getBalance` run without a
  prompt, as the connected wallet reports under its own method-policy property. Otherwise AppKit shows
  0, since it has no way to show nothing; hide the balance with `<appkit-button balance="hide" />`.
- **EVM and Solana calls.** `sendTransaction`, `estimateGas`, `writeContract`, `writeSolanaTransaction`,
  `grantPermissions` and `revokePermissions` throw rather than report a success that never happened.
  Transact through the wallet's own methods (`sendTransfer`, `signPset`, `processConfidentialTransaction`).

## Any injected CAIP-25 wallet

The agnostic core works for any such wallet — supply the specifics instead of the Liquid preset:

```ts
import { InjectedCaipAdapter } from '@repo/appkit-injected-adapter'

const adapter = new InjectedCaipAdapter({
  namespace: 'bip122',
  wallets: [
    {
      connector: {
        id: 'my-wallet',
        name: 'My Wallet',
        rdns: 'com.example.wallet',
      },
      getProvider: () => window.myWallet,
      methodPolicyProperty: 'my_methodPolicy',
    },
  ],
  methods: ['getBalance', 'signMessage'],
})
```

## Exports

- `LiquidAdapter` — the Liquid preset adapter (zero config).
- `InjectedCaipAdapter` — the agnostic core adapter.
- `liquid` / `liquidTestnet` / `liquidRegtest` / `liquidNetworks` — Liquid chains built with AppKit's
  `defineChain`.
- `liquidUniversalProviderConfigOverride` — AppKit's WalletConnect config: the Liquid methods, events
  and chains instead of AppKit's Bitcoin defaults.
- `CAIP25_METHODS` and the `Caip25*` types — the injected extensions' session envelope.
- `liquidWalletRpcMethods` — the preset's method set.
- `createWalletClient` — the Liquid methods of `@repo/wallet-rpc`, typed, over any `CaipInvoke`.
- `createSession` / `getSession` / `invokeMethod` / `revokeSession` / `CAIP25_METHODS` — raw CAIP-25/27
  RPC helpers against any provider with a `request` method.
- `createInjectedProvider` / `waitForProvider` — the AppKit-compatible provider bridge.
- Types: `InjectedCaipAdapterOptions`, `InjectedWallet`, `LiquidAdapterOptions`, `Caip25Scopes`,
  `RawInjectedProvider`, …
