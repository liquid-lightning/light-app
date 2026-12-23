# Product

<!-- impeccable:product-schema 1 -->

Facts come from the code, stories, and copy of `apps/mobile` (Dec 2026). Lines marked _(inferred)_ are not confirmed by the owner.

## Platform

adaptive

One shared brand layer (heroui-native, themed) on iOS and Android. Structure and system behavior follow each OS: safe areas, edge-swipe and system Back, native menus on iOS and sheet menus on Android, Face ID / Touch ID / fingerprint / iris. Phones first; iPad is enabled in the build (`supportsTablet`), but no tablet layout exists.

## Users

People who hold Liquid and Bitcoin assets themselves and want to pay and get paid over Lightning from a phone, without running a node. _(inferred)_

- Everyday job: see balances, send, receive, pay a Lightning invoice, and check what happened.
- Occasional job: move money between the wallet and Lightning (top up, withdraw), open or close a channel, and approve requests from web dapps.
- Expert job: inspect and operate the node (channels, node wallet, UTXOs, history, route check, faucet on test networks). This is a small group of users, and the tools stay available to them. _(inferred)_

## Product Purpose

A self-custodial multi-chain wallet with a hosted Lightning node per account and network, plus a WalletConnect bridge for dapps. Intro claim: "A full core Lightning node in your pocket."

Success: a user sends, receives, and pays over Lightning without needing to understand channels, node state, or fee balances, and never loses money through a confusing step. _(inferred)_

## Positioning

- Liquid-first: confidential assets, issued assets (for example USDt), and Lightning channels per asset, not only for BTC.
- Wallet keys never leave the phone. The Lightning part runs on a service-hosted node, and the copy states this custody openly.
- One app for the wallet, the Lightning node, and dapp signing (PSET, PSBT, Lightning methods, contract actions).

## Operating Context

- Phone in hand, often in a short session: pay, receive, check status.
- A Lightning payment can run in the background ("keep using the app while it routes"). The node can be asleep or waking, so many screens show a short waiting state.
- Dapp requests arrive from a web page over WalletConnect (QR, pasted link, or `wc:` / `lightspear://` deep link), including while the app is locked.
- The wallet shows either the main networks or the test ones (Liquid Testnet, Bitcoin Signet, custom regtest), never both. On the test ones, one network is selected per chain family, and Home carries a Testnet mark. A dapp's request names its own network, whichever the wallet shows.
- One scanner on Home reads an address, a Lightning invoice or a WalletConnect link.
- Anyone can send a Liquid token. Home shows native coins, assets the app or the network's registry names, assets on Lightning and what the person chose. A token that copies a known ticker and one no registry names wait under Other tokens.

## Capabilities and Constraints

**Model.** Wallet (one recovery phrase) → accounts → one chain account per network → holdings (an asset on a chain, with an on-chain part and a Lightning part). Lightning exists per account × Liquid network.

**Zones.**

- Home (tabs: Home, Settings): asset carousel, Send, Receive, activity, and the asset sheet with Lightning actions.
- Lightning: top up, withdraw, open or close a channel, fee balance, invoice, payment.
- Settings: accounts and wallets, networks, authentication, auto-lock, appearance, language, display unit, diagnostics.
- Lightning node: status, channels, and Advanced tools.
- Local auth: passcode, biometrics, lockscreen.
- Dapps: connect, sessions, request approval.
- Onboarding: create or import a phrase, verify it.

**Money safety (must stay).**

- Every send and move goes form → review → result. Back is locked while a move runs. "Outcome unknown" offers only Done or the same retry (idempotency).
- A double pay is never possible from the UI. A payment shows as failed only after the node reports the result.
- Danger confirms: close channel, release coins, remove account or wallet, and reset (the user types RESET).
- Recovery phrase: screen capture is blocked, the clipboard clears after one minute, and reveal needs auth.
- Passcode: 5 attempts per cycle, escalating lockouts, then permanent lock (reset only).
- Dapp write requests always need review. Only reads can be pre-allowed. An impersonation warning shows for invalid dapp identity, and an "Unverified" chip shows for unknown identity.

**Many states per screen.** Loading, load failed, syncing, sync failed, empty, pending, routing, expired, not found; node connecting, starting, waking, idle, offline, failed; channel opening, active, closing, offline. Each one is a designed state (see the stories and the app map in `tools/app-map`).

**Copy.** Source text as i18n keys, in English and Ukrainian. Balances can be hidden; what is about to be confirmed and what already happened never is. Units: one unit for the native coins everywhere (whole coins by default, sats in Settings); issued assets in their own symbol.

**Flows may move.** Functionality is complete, but its place in the app is not fixed. A redesign may move, merge, or split flows when the result is simpler, as long as every capability and every safety rule above stays.

**Known complexity to address (from the code).**

- Lightning is split between Home and Settings. Enable it in Settings, and manage several channels in Settings.
- Node state shows in four places.
- Channel close and fee-balance rows are built twice.
- Home Send and Receive overlap with the node-wallet Send and Receive.
- Dapp session pages exist in two places.
- "Import account" in Settings creates a new wallet.

**Open decisions.**

- Whether Send and dapp approvals need passcode or biometrics. Today only Enable Lightning, node reset, auth changes, and phrase reveal ask.

## Brand Commitments

- Name: **Liqht App** (user-facing). The code identity stays `lightspear` (deep-link scheme, slug, WalletConnect). `env.ts` still builds with the display name "Lightspear".
- Voice: plain, short, and literal. It says what happened and what to do next, and it names risk without drama ("The operator can spend it.", "This may have been sent.").
- Components: heroui-native stays as the component base. The app overrides it where the design needs this. No replacement UI kit.

## Evidence on Hand

- App map: 251 stories on 45 screens, as iPhone 18 Pro screenshots, in `tools/app-map/public/data`.
- Stories beside each screen (`*.stories.tsx`) with synthetic data.
- No real user data, testimonials, metrics, or store listing. Do not invent any.

## Product Principles

1. Money first, mechanism second. Show what the user can send and receive. Keep channels, node wallets, and UTXOs a step away for the users who need them.
2. Never make the user guess the outcome of a payment. Every move has a clear pending, done, failed, or unknown state.
3. State custody and privacy facts openly, close to where they apply.
4. One place per job. Remove the duplicate entry points when a flow moves.
5. Every state is designed: loading, empty, failed, and waiting for the node are part of the product, not an afterthought.

## Accessibility & Inclusion

No set standard. Floor: system text sizes (Dynamic Type / font scale), 44 pt (iOS) and 48 dp (Android) touch targets, light and dark appearance (`userInterfaceStyle: automatic`), and Reduce Motion. _(inferred)_
