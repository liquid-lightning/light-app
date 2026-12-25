---
version: 1
slug: "home-asset-lightning"
primary_target: "src/app-screens/app/screens/Home/screens/Asset/components/LightningTab/index.tsx"
related_targets:
  - "src/app-screens/app/screens/Home/screens/Asset/index.tsx"
  - "src/app-screens/app/screens/Home/screens/Overview/components/AssetsCarousel/components/AssetSlide/index.tsx"
  - "src/app-screens/app/screens/Home/screens/Lightning/"
  - "packages/wallet-core/src/lightning/"
---

# Asset page: Lightning, and resumable Lightning operations (spec)

Status: design decided with the owner on 23 Dec 2026 and built the same day. This file is the single source of truth for this work. The full discussion, rejected rounds and their reasons are in `tmp/lightning-operations-brief.md` (gitignored, local history only); where it and this file differ, this file wins.

- **Mode:** Operate. The asset's page (`/asset`) and its Lightning tab; Home's gauge for the same money.
- **World:** established: DESIGN.md "The Quiet Instrument", the Deboss Rule (pressed grooves), Geist numerals, Current Blue for Lightning only.
- **Sketches:** `apps/mobile/.impeccable/mocks/decision/sheets/` (gitignored, local). The final ones are listed in "Sketch index"; everything else in that folder is history. Sketch numbers are illustrative; where a sketch and this text differ, this text wins.

## The money model (facts checked in wallet-core)

Three places, a chain:

```
wallet (phone, on-chain, own keys) ⇄ node on-chain wallet (at the Lightning service) ⇄ channels (Lightning)
```

- Only channels pay and get paid over Lightning. A channel is funded from the node's on-chain wallet (`openChannel` spends `onNode`); a close always lands on the node.
- A channel can only be opened and closed: no splice in/out, no channel fees, no rebalancing. Money inside moves by payments only. With a channel open, adding to Lightning means opening another channel. Nothing in core stops several channels per asset (all with the provider's swap node).
- Node money is needed for: opening channels (their source), the emergency reserve while a native channel is open (`emergencyReserve`, for closing safely), an issued asset's fee balance (L-BTC on the node; its channels need `ASSET_CHANNEL_MIN_FEE_BALANCE`). Lightning payments pay their fees from the channel, not from the node.
- Invoices belong to the node and an asset (`LightningInvoice.assetId`), not to a channel.
- Yours to pay (`canSend`) is the asset's own money in its channels less reserves. Room to be paid (`canReceive`) is the provider's side: not the owner's money. Paying makes room; being paid fills it. No setting changes the room; it moves only by paying, by a new dual-funded (issued-asset) channel, or by a close (removes it).
- `LightningBalance`: `inChannels`, `moving`, `onNode`, `onNodeConfirmed`, `canSend`, `canReceive`. Today's "In Lightning" = `inChannels + moving + onNode`; this spec splits it (see Split).

## Decisions

### 1. The split (asset page head and Home's gauge): three parts
- The head's split groove: **In wallet | On node | In Lightning**, wallet in `--wallet`, node in Muted at about 55%, Lightning in Current Blue. "In Lightning" is channels only (ours: `inChannels` incl. reserve). "On node" is the node's on-chain money of this asset, including money of operations in flight between wallet and channel. Legend in three columns, label over value (sketch `z1`).
- The "On node" legend item carries an ⓘ (not a chevron) and is a button: it opens the node sheet (§4). Hit target ≥ 44 pt.
- Home's gauge outer ring follows the same three parts, the inner arc stays the channels' Yours to pay (solid) / Room (dashed), the legend reads "In wallet · On node · In Lightning" then "Yours to pay · Room" (sketch `home3p`). Approved by the owner on 23 Dec 2026.
- An issued asset's split is in its own unit; its fee balance (L-BTC) never enters it.

### 2. Asset page structure (R2) and the doors
- Tabs Activity | Lightning. Without a Lightning part the tab bar does not draw; the mechanism (`tab` search param) stays.
- Home: "Activity ›" opens `/asset?tab=activity`; a tap on the gauge opens `tab=lightning` when the asset has Lightning, else `tab=activity`.

### 3. Lightning tab (sketch `z1`)
Top to bottom:
1. **Lightning card, read-only: the glass.** A pressed groove: solid blue "Yours to pay", dashed "Room to be paid"; values under it; one caption that is always true for this case:
   - room > 0: "Paying makes room; being paid fills it."
   This is the caption for every asset: every new channel starts with room (see Results).
   No buttons on this card.
2. **Channels** section, head action "+ Open a channel" (opens §6). One row per channel, a tap opens its page (§5):
   - active: "Channel 1 · Active", "Yours 0.0034 · room 0.0016"
   - an operation in progress shows on its channel's row with a small spinner: "Channel 2 · Opening", "0.0010 · step 1 of 2, to your node"; "Channel 3 · Closing", "0.0020 · step 2 of 2, to your wallet". The opening row exists from the first step (drawn from the operation's record until the node lists the channel); the closing row stays until the money is in the wallet.
   - stopped: chip "Stopped", the reason in one line; actions on the channel page.
   - peer offline: chip "Peer offline", "Payments over this channel wait for it."
   - Channel names: "Channel N" in order of opening unless the node gives a better name.
3. **Tools:** Invoices (the asset's: "1 waiting to be paid") and, on a test network, Faucet ("Test L-BTC on Liquid Testnet").
4. **Custody line:** "The Lightning part is held by the service. The operator can spend it." + "Custody" link to Settings › Lightning custody.
No "In progress" section, no node card, no "Settings" header.

### 4. Node sheet (from the "On node ⓘ")
Sketches `z1s` (L-BTC), `nu` (USDt).
- Title "On your node · 0.0035", sub "On-chain, at the Lightning service. Channels open from here."
- Rows (only those that apply): "Reserve · Stays while a channel is open" (native only); "Free · Yours to move or open a channel with"; "On its way · Channel 2 in · Channel 3 back to wallet"; for an issued asset "Fee balance · L-BTC that pays USDt channels' network fees" with its amount in sats and "Top up".
- Buttons: "Top up" (§7), "Move to wallet" (§7).

### 5. Channel page (sketches `x2`, `y2`, `cs`, `cc`)
- Doubles as the operation's page: while opening or closing, the steps come first.
- Active: state chip, this channel's glass, facts (Opened, Size, Its reserve, Opening transaction with copy), one button **"Close channel"** (danger tone, not filled). (`x2` shows the old label "Close and return to wallet": use "Close channel".)
- Opening: steps "Sending to your Lightning node · Waiting for the network, about 2 min" (live) and "Open the channel · Next"; the glass it will make; "If you close the app, it goes on when you open it again."; facts Started, From your wallet / From your node.
- Stopped: chip "Stopped"; the done step with its txid; the failed step "Couldn't open the channel · The Lightning service turned it down. Your 0.0010 is on your node."; buttons "Try again", "Move to wallet".
- Closing: steps "Closing the channel" (live), "Move to your wallet · Next · network fee about …"; "Payments over it have stopped. If you close the app, it goes on when you open it again."; facts Closing, Coming back.
- Route: today the channel page lives only under Settings (`settings/account/[accountGroupId]/lightning/[chainId]/(node)/channels/[channelId]`). Add a Home route (e.g. `(home)/lightning/[chainId]/channel/[channelId]`) and move the page implementation to the narrowest owner shared by both (routing + file-structure skills). Until the node lists a channel, the page is addressed by the operation id.

### 6. Close confirm (sketch `x4b`)
Sheet: "Close Channel 1?", "Payments over it stop now. Its 0.0035 goes to your node, less the network fee." A row "Then move it to your wallet · A second step, network fee about …" with a switch, **on by default**. Button: "Close and move to wallet" (on) / "Close channel" (off); "Cancel".

### 7. Open a channel, and the node's moves: one screen each, the amount is the field
- **Open a channel** (sketches `y3a`, `y3b`): title "Open a channel"; asset picker and "Free on your node 0.0002"; the big amount is the input itself (React Native `TextInput`, `keyboardType='decimal-pad'`, the system keyboard with the locale's separator, no custom numpad); under it the sources:
  - under the sources, always: "N steps · network fees about …" and "Ready to pay …, to be paid up to …" (sketch `r22-open.png`, A; `y3a`/`y3b` show the older line)
  - the node covers it: "From your node 0.0002 · Its free money"
  - the node has no L-BTC reserve yet (its first channel): the wallet's line includes it and a line under it says so: "Of it, the reserve 0.00025 · Stays on your node while a channel is open". The typed amount goes into the channel whole (option A, owner, 23 Dec 2026).
  - it does not: plus "From your wallet first 0.0008 · Sent to your node, then the channel opens"; "2 steps · network fees about …"
  - an issued asset whose fee balance is short: one more step tops the fee balance up from the node's L-BTC, shown as its own source line with its amount (the allowance decided on 22 Dec: never a separate chore).
  One button "Open the channel" above the keyboard; no separate review screen; no glass on this screen. The lines update as you type.
- **Top up your node** (`tu`): "In wallet 0.0095 · Max"; "From your wallet to your node · 1 step · network fee about …"; "Top up".
- **Move to wallet** (`mw`): "Free on your node 0.0002 · Max"; "From your node to your wallet · 1 step · network fee about …. The reserve stays."; "Move to wallet".
- Input rules for all three: one separator; at most the asset's decimals (0 when the display unit is sats); paste sanitized; Max = what can move after fees.
- The existing `/lightning/[chainId]/move` (Top up / Withdraw with a direction switch) becomes the two node moves, entered from the node sheet with a direction and without the switch. `/lightning/[chainId]/open-channel` becomes §7's screen.

### 8. Receive: the room warning (sketch `w-grid-*`, row W3)
In Receive over Lightning, when the amount passes the room, warn on the amount with a way out that works for this asset:
- every asset: "Over Lightning you can be paid up to 0.00098. Open a channel to get about as much room as you put in, or use an on-chain address." (sketch `r22-tiles.png`)

### 9. States of the tab (sketches `sn`, `sr`, `so`, `qs`)
- No channel: the Lightning card says "No channel", "Open a channel to pay with L-BTC over Lightning.", primary "Open a channel"; tools and custody stay.
- Can't reach Lightning: a card "Can't reach Lightning · Payments and moves wait until it answers." with "Reconnect"; channels dimmed.
- Lightning off on the network: no tabs; under the total a card "Lightning is off on Liquid Testnet · Pay and be paid instantly in L-BTC. The Lightning part is held by the service: the operator can spend it." with "Turn on" and "Custody". Activity below.
- Node starting: one card, not two (N4).
- Two different failures, two words (N3): node unreachable → "Can't reach Lightning" (Reconnect); peer offline → on the channel row (wait).

### 10. Words used everywhere
"Yours to pay", "Room to be paid" (short "Room" in Home's legend), "On node", "Open a channel", "Close channel", "Move to wallet", "Top up", "Opening", "Closing", "Stopped", "Peer offline". Replaces "Can send / Can receive", "Add to Lightning", "Back to wallet", "Withdraw". All copy goes through i18n (en + uk), keys are the English text.

### 11. One token on several networks (owner, 25 Dec 2026)
- Which assets are one token is said by the app's own list (`KnownAsset.token`), never by a ticker. BTC and L-BTC, and test coins, stay apart. A token with money on one network looks as it always did.
- Balance: the sum over the networks turned on in Settings. A network not read is left out of it and named ("Syncing …", "Couldn't sync …").
- Home: one slide; the inner arc is one network's Lightning, the one that can send the most, since a payment goes through one network.
- Asset page: "N networks" by the total unfolds its groove into one per network and only that; up to four show, else the three largest and "N more networks", one not read first. A network opens its sheet: its split, Lightning off there, asset ID, explorer. The page is never filtered by a network.
- "On node": with several nodes, which one first.
- Lightning tab: "In one payment · on …", then the channels with their network; "Open a channel" asks on which.
- Receive: Address | Lightning, the network over both. Send: the network first, then the recipient, which never changes the network or the token: one of another network is refused. An invoice where Lightning is off offers to turn it on.
- One list picks a network everywhere (`NetworkSearchSheet`); it is searched from six networks up.

## Resumable operations (wallet-core)

Each multi-step Lightning move is an operation, persisted and resumed until done. No artificial speed-ups (no `minConf: 0`): wait for confirmations as long as they take.

- Kinds: open a channel (optional wallet → node, optional fee-balance top-up, open); close a channel (close, optional node → wallet); node top-up and move to wallet are single-step but go through the same record so they show and resume the same way.
- Record per operation: kind, scope (account group + chain), asset, amount, steps with status, txids, idempotency keys, created/updated time, stop reason. Stored in the secure vault next to the node records (`nodeRecords.ts`, `SecureVaultStorage`).
- **Double-send guard (must):** keyed moves are memory-only today (`keyedMoves.ts`, `createKeyedMoves()` holds a `Map`). Persist "about to broadcast" and the txid the moment a step is broadcast; on resume, look the transaction up before sending anything.
- Resume: on unlock / app start, on `lightningChanged`, on an interval while the app is open. iOS gives no background time: a step finishes when the app is opened, and the UI says so.
- Runs through the per-scope serial queue (`serially`), emits `lightningChanged`.
- App side: read operations with a query (e.g. `lightningQueries.operations(scope)`), start them with mutations; the channel rows, the channel page, Home's pill and the split read from it.
- Activity: a finished operation is one row ("Opened a channel · 2 steps", "Closed a channel · back to wallet"), grouping its txids (core already labels move txids with `labelMove`), opening the channel page.
- Tests: resume after each step from a persisted record; broadcast → app killed → restarted: no second send; a failing step stops as "Stopped" with its reason; Try again and Move to wallet from a stopped open; close with and without the second step.

## Verify before build (on testnet)
1. Does a new L-BTC channel get any room (`fund_channel` from our side only, or does the provider's funder add)? Decides the L-BTC captions and Receive copy.
2. Does Ember accept a second channel per asset with the same swap node (L-BTC and USDt)?
3. How to compute "Free on your node": `onNodeConfirmed` − reserve − (fee balance for issued assets)? Can the node send an arbitrary part to the wallet (`withdraw` with an amount)?
4. Fees: how to estimate each step's network fee for the screens (open, top-up, withdraw, close).

### Results (23 Dec 2026, Liquid Testnet, two disposable nodes)
1. **L-BTC channels are dual-funded too.** Put in 30,000 sats: total 60,000, room 29,400 from the start. Put in 74,600: room 73,108. So "None yet", "a new L-BTC channel has no room", "pays right away, to be paid over it pay from it first" and the L-BTC-only Receive copy are false (§3, §7, §8). New copy approved by the owner on 23 Dec 2026 (sketches `r22-open.png`, option A, and `r22-tiles.png`); §3, §7 and §8 carry it.
   - Room = amount − reserve; the reserve is 1% of the channel's total (2% of the amount), at least 546 sats.
   - Yours to pay (L-BTC) = amount − reserve − 6,840 sats kept for the channel's own fees: 30,000 in gives 22,560 to pay. USDt: 50 in gives 49 to pay and 49 room.
2. **Several channels per asset work**, L-BTC and USDt, with the same swap node. A second open while the first confirms fails ("Could not afford … 0 available UTXOs"): the change is unconfirmed. Channels were usable about 1 minute after opening.
3. **Free on your node.**
   - The node refuses any L-BTC open or withdrawal that would leave less than `emergencyReserve` (25,000 sats): error 313. This holds for the **first** channel too, so an empty node needs amount + 25,000 + fee.
   - To open: L-BTC on node − reserve − fee. To withdraw: the same while a channel exists; without channels the review reports no reserve. "Withdraw all" with channels sent everything but exactly the reserve.
   - An arbitrary part can be withdrawn (L-BTC and USDt).
   - After any L-BTC move the change is unconfirmed, so nothing on the node can be spent until the next block. An operation must wait for it, not fail.
   - Issued asset: all of it on the node. Each USDt channel took about 2,950 sats of fee balance and did not give them back on close; a USDt send took 368.
4. **Fees.** The node reports rates and estimates (`feerates`), but its estimates (open 177, close 170 sats) are too low for Liquid. Measured at 1,012 sats/kvB: open 272, withdraw or fee-balance top-up 260, cooperative close 288 sats. So: rate × about 269 / 257 / 285 vB with one input. The top-up from the wallet: `inspectTopUp`.
5. **Found on the way (core, to fix in this work):**
   - A closed channel stays listed as `ONCHAIN` for about 100 blocks and counts in `moving` while its money is already on the node: counted twice. The same for `CLOSINGD_COMPLETE`.
   - Until an L-BTC move confirms, its spent (reserved) outputs count in `onNode` together with the change: counted twice (100,000 sats read as 169,728).
6. **Finding a move again after a restart:** the node lists its own transaction at once, unconfirmed, with its inputs; a close is the transaction that spends the channel's funding output.
7. **The reserve outlives the last channel:** the node holds it while it lists any channel, closed ones included, about 100 blocks after the last close. An issued-asset channel opens without it: it needs only the fee balance.
8. **The node pays unconfidential addresses only** ("Could not parse destination address" for a confidential one), so L-BTC moved to the wallet arrives as explicit coins. The wallet counts them and Send cannot spend them yet: LWK's `utxos()` skips explicit coins, which the Liquid binding must add itself (`packages/wallet-native/rust/crates/liquid/src/tx_builder.rs`). Open.
9. **The built operations, run for real:** the process was killed after each start. Opening 30,000 sats from the wallet took 1 min 45 s to a usable channel; closing it and moving the money to the wallet, 1 min 42 s. One transaction per step, one activity row per operation.

## Build order
1. ~~Verify the four items above.~~ Done, see Results.
2. wallet-core: operation records, resumer, double-send guard, close + move, open with sources; tests.
3. App data: operations query and mutations; the split's three parts from `LightningBalance`.
4. Asset page: three-part split with the node sheet; Lightning tab (glass, channels with operations, tools, custody); states.
5. Open a channel screen; node moves (from `move`); close confirm; channel page under Home.
6. Receive warning.
7. Home gauge three parts and the words of §10 everywhere.
8. Stories for every state above; captures; app map; DESIGN.md (the split, the glass, the operation row).

## Superseded: do not build
- Add / Back to wallet buttons on the Lightning card; a separate "Back to wallet" form with an amount.
- An "In progress" section; a separate `/operation/[id]` page.
- "From your wallet" / "back to your wallet" copy for opening and closing (they go through the node).
- The node as its own card on the tab.
- "Can send / Can receive" wording; the Move page's direction switch for Lightning.
- A review screen before opening a channel; the glass on the open screen.
- About tab (removed earlier), Q2 (operations mixed into one card), the three-pocket cards, vessels, rails (rounds 9–13).
- The Overview brief's D1 doors and its "Round 2" Lightning tab description: replaced by §2 and §3.

## Stays in Settings › Lightning
Node status (reconnect, delete and recreate the node), Advanced: the node's facts, payments and invoices with parameters, check route, UTXOs, node history. The node's Receive and Send are in the token's node sheet; invoices and the faucet are on the Lightning tab.

## Sketch index (final)
All in `apps/mobile/.impeccable/mocks/decision/sheets/`, `-pair.png` = light | dark; source `sketch.html?v=<id>&t=light|dark[&h=<px>]`.

| Screen | Sketch |
|---|---|
| Lightning tab (Z1, ⓘ on node) | `z1-pair.png` |
| Node sheet, L-BTC | `z1s-pair.png` |
| Node sheet, USDt | `nu-pair.png` |
| Channel page, active | `x2-pair.png` (button label: "Close channel") |
| Channel page, opening | `y2-pair.png` |
| Channel page, stopped | `cs-pair.png` |
| Channel page, closing | `cc-pair.png` |
| Close confirm | `x4b-pair.png` |
| Open a channel, node short / node covers | `y3a-pair.png`, `y3b-pair.png` |
| Top up your node / Move to wallet | `tu-pair.png`, `mw-pair.png` |
| Tab: no channel / can't reach / Lightning off | `sn-pair.png`, `sr-pair.png`, `so-pair.png` |
| Peer offline and other state blocks (older layout, copy still valid) | `qs-pair.png` |
| The glass in three cases + Receive warnings | `w-grid-light.png`, `w-grid-dark.png` (rows W2, W3) |
| Home gauge, three parts | `home3p-pair.png` |
| Home pill states (E2, built) | `f-states.png` |

## Still open after the build
- The new screens were checked in Storybook on iOS only: not on a device with a live node, not on Android.

## Other open work in the Home zone (not part of this spec)
Tracked in `tmp/lightning-operations-brief.md` § "Elsewhere, still open": Overview 4–7 (overview across coins, testnet marker on Home, account avatar and DiceBear picker, contrast fixes); activity rows show a txid as "From:"; three copy claims that are not true (recovery phrase and Lightning keys, the channel reserve "kept", the fee balance outside the total); Send's on-chain amount ignores the display unit; a live check of animations; the final cleanup, one recapture, the app map.
