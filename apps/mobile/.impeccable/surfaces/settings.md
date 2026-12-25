---
version: 1
slug: "settings"
primary_target: "src/app-screens/app/screens/Settings/screens/Root/index.tsx"
related_targets:
  - "src/app-screens/app/screens/Settings"
  - "src/app-screens/app/screens/Settings/screens/Account"
  - "src/app-screens/app/screens/Settings/screens/Wallet"
  - "src/app-screens/app/screens/Settings/screens/Accounts"
  - "src/app-screens/app/screens/Settings/screens/ImportPhrase"
  - "src/app-screens/app/screens/Settings/screens/Networks"
---

# Settings: the whole route (working brief)

Status, 25 Dec 2026: **all sections are approved and built.** What is left is under "Open". Code starts only after the owner has approved a drawing. A "yes" to one screen is not a yes to the rest.

- **Mode:** Operate. World: DESIGN.md "The Quiet Instrument".
- **Drawings:** `tmp/settings/v3/index.html`, laid out as the route tree: page, sheets, states, short messages. Local, ignored by git.
- **Source:** `tmp/settings/tree/` (`screens.ts` holds the tree). `bun tmp/settings/tree/build.ts` rebuilds the page and stops being quiet when a Settings route file has no section, a screen folder or a capture is missing, or a listed message is not in `en.json`; it also lists the copy that is new to the app.
- **Data:** the stories' fixtures and the core's defaults (account names, built-in networks). Five phrases by three accounts is the owner's own stress case; no fixture has it.
- **Today's screens:** `tmp/screens/2026-12-23T18-09-29-997Z/{light,dark}/`. Look at them and at the code before drawing: drawings made from memory lost functions twice.

## How we work on it

One group at a time: the owner looks at it → changes → approval → next group.

A built section sets `done` on its route in `tmp/settings/tree/screens.ts`.

## Every page

Section numbers are those of the drawings.

| Route | Section | What changes |
|---|---|---|
| `settings/` | 1 | Current account and "All accounts" instead of the list; new "Avatar style" |
| `settings/accounts` | 4 | New route: phrases and their accounts |
| `settings/import-phrase` (was `add-account`) | 5 | Import is a page, a new account is a sheet |
| `settings/account/[id]` | 6 | Name and rename in the header; one Lightning row (or the card with "Turn on" and "Custody" while it is off), the phrase, up to three dapps and "All dapps" |
| `…/connected-dapps`, `/[sessionId]` | 7, 8 | Reads switch, the rest says "Each time"; accounts and the default account can be changed |
| `…/lightning` | 9 | Was only a redirect. Now the list of networks that offer Lightning, each with its node's state or "Turn on" |
| `…/lightning/[chainId]` | 10 | One network's node: state, custody, Advanced |
| `…/advanced` | 11 | Laid out as the token's page: the node's name and facts (all of Node info), Pay and Invoice as the ink capsule with Check route under it, On node by token (opens UTXOs), the three newest transactions |
| `…/custom-payment`, `/custom-invoice` | 12, 13 | As redesigned on 23 Dec |
| `…/route-check` | 14 | Destination, then the amount in `AmountEntry` with the defaults as facts, then the result |
| `…/node` | 15 | Goes: its facts are the passport |
| `…/history`, `/utxos` | 19, 20 | History names the move, as Home's activity does, not the transaction ID; outputs are grouped by token, each with its sum, the fee balance apart |
| `…/node-wallet`, `/receive`, `/send` | 16–18 | Go. The token's node sheet (30) has Send and Receive, which first ask where: the wallet (today's Move to wallet and Top up) or another address, in `(home)/lightning/[chainId]/node/send` and `/node/receive` (36, 35), with the steps of the ordinary Send and Receive |
| `settings/wallet/[walletId]` | 25 | Hidden words, passcode, words; removing the last phrase is the reset |
| `settings/networks`, `/all`, `/[chainId]`, `/add` | 26–28 | Test networks switch, "Show on Home"; `/all` is the new list with the servers, where the protocol of a new network is chosen in a sheet |
| `…/advanced/invoices`, `/faucet` | 31, 33 | Moved to Home, for one token |
| `…/invoice/[paymentHash]`, `/channels/[channelId]` | 32, 34 | Home's pages stay, Settings' copies go; the channel gets "Technical details" |
| `(home)/`, `/asset` | 29, 30 | The account menu groups by phrase; a node transaction opens in a sheet, the same one as in the node's history |
| `dapps/`, `dapp-request` | 37, 38 | A close button; up to three accounts listed, more in a sheet; the real-money notice; the account named with its phrase |
| `(local-auth)/lockscreen` | 39 | The reset sheet it shares with removing the last phrase |
| `(local-auth)/set-passcode`, `/enable-biometrics` | 2, 3 | Nothing |

## Where new data comes from

Checked in the code on 24 Dec 2026. A screen must not show what this table cannot give.

| On the screen | Source | State |
|---|---|---|
| "This dapp claims to be … but is …", "Unverified" | WalletConnect Verify, read when the dapp connects and stored with its session (`requester.verified`) | exists; as fresh as the connection |
| Lightning on or off for any account | The vault, without waking the node | exists, per account and network: each pair has its own node, balance and channels |
| A node's state in the list of networks | `status(scope, 'passive')`: asks the service, never wakes the node | exists |
| A Lightning amount for an account being removed | The node, which may not answer | not shown; the warning names the account only |
| Changing a connected dapp's accounts | `updateDappSession` runs only when the dapp asks | built: `dappSessions.setAccounts`; the dapp is told by `wallet_sessionChanged` |
| Default account of a dapp | Today: the account selected on Home, else the first | built: `defaultAccountGroupId` on the session, `dappSessions.setDefaultAccount` |
| "This recovery phrase is already added" | Compare with the phrases in the unlocked vault | built: `RecoveryPhraseExistsError` |
| Several test networks at once | Today: one per family | built: `chains.setTestChainShown`; `ChainsState.selected` lists the networks shown. The last one shown stays on; a new custom one starts off |
| "Mainnet transaction" | The request's chain and the test-network switch | built: `MainnetNotice` |
| "Signing with Account 1 · Phrase 1" | Today: the request carries the account's name only | built: `accountGroupId` beside the name |

## The owner's decisions

- 22 Dec: the person picks the avatar style in Settings, all DiceBear CC0 styles.
- 23 Dec: Pay and Invoice with parameters live on expert screens (B), with "Add a parameter" (B).
- 24 Dec: general app settings stay in Settings, at the bottom. Closed.
- 24 Dec: Lightning is turned on per account. What moved to the token page leaves Settings; the account's Advanced stays. "Do not sacrifice functionality; I may not list everything."
- 24 Dec: a second network with Lightning is certain. Several networks are the normal case: nothing in the design or the code may assume one. The core takes an endpoint per network; `LIGHTNING_EMBER_*` take a list.
- 24 Dec: turning Lightning on from the account takes several networks at once: checkboxes, not radios. Only the first real network is checked at first, since Lightning can't be turned off later. Where some fail, the sheet stays with those.
- 24 Dec: adding (deriving or importing) and managing accounts stay.
- 24 Dec: a person does not manage networks. Networks are turned on and off, not chosen; an enabled one brings the selected account's tokens to Home, the token list, Send and Receive. Custom networks and several test networks stay possible. "Networks are clear."
- 24 Dec: no account switching in Settings.
- 24 Dec: accounts are not stacked on the root: five phrases with three accounts each must not push the settings down. A phrase and its accounts must not look like equals.
- 24 Dec: **a list never grows inside another page.** The parent shows one row or a preview with a fixed limit and an "All …" row; the whole list gets its own route. Broken twice: accounts on the root, then Lightning networks on the account page.
- 24 Dec: the owner liked the account page with icons, states, the "Turn on" card and three dapps. Flattening it to three bare rows was "worse UI and cut functionality". Fix the thing pointed at; leave what he liked alone.
- 24 Dec: avatar, name and edit go in the account's header; page titles go in the header.
- 24 Dec: the account page links to its recovery phrase.
- 24 Dec: confirmations are sheets, not dialogs.
- 24 Dec: the reset sheet is one shared sheet.
- 24 Dec: drawings use the real code and real data, and follow the route hierarchy.
- Recovery phrases use the onboarding components.
- 25 Dec: 25–37 go together, since they depend on 1–10 (dapps and the lock screen were 35–37 then, now 37–39).
- 25 Dec: Advanced is not a list of rows: the node's passport first, its history last, in the format of Activity.
- 25 Dec: the Node wallet page goes. The node's balance and its actions belong to the token, in the sheet that "On node" opens.
- 25 Dec: one token across several networks (merging, the arc over several nodes, networks inside the token page) waits until the rest is done. The first proposal was too complex.

## Rejected: do not bring back

- A Lightning row per network on the account page.
- An account page of three bare text rows.
- A network picker on the Lightning page: it reads as "Lightning moves to the chosen network" and lists networks that have none. (Removed 24 Dec after the owner's question.)
- The old menu in new paint; thirteen equal rows with icons.
- Restoring a removed account as a block in "Add account".
- Nine rows with descriptions on the Lightning page: "a page from a reference book".
- Letter cells for typing RESET.
- Advanced as a passport of small stat tiles, three icon tiles and an orphan UTXOs row; an amount typed in a boxed field (25 Dec, "you made it up"). An amount is always `AmountEntry`. Drafts are made of the app's own components, not of look-alike HTML.
- "Who holds your money" and other invented copy. Use the app's own words.
- Rewriting the app's business logic under the name of UX.
- All drawings in one heap.

## Open

- **One token across networks, last.** Today a holding is an asset on one network, so the arc always reads one node. Where two networks hold a token of the same name, Home's slide and Send name the network instead of the asset.
- **Repeated names.** The core names every imported account "Imported account" and its next ones "Account 2", "Account 3", so several phrases read the same. The avatar and "Phrase N" tell them apart.
- "Add" takes the lowest free index, so a removed account comes back: its phrase is still on the phone and cannot be imported twice.
- Channels, invoices, the faucet and the node's Receive and Send of another account need switching to it on Home.
- The node sheet opens from a token's page, so a token the account has never held cannot be received straight to the node.
- Missing in the app, not drawn: turning Lightning off; changing a passcode without turning it off first.
- Rewriting awkward copy in the app (en, uk).
