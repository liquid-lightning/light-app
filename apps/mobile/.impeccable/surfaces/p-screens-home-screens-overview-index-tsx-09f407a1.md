---
version: 1
slug: "p-screens-home-screens-overview-index-tsx-09f407a1"
primary_target: "src/app-screens/app/screens/Home/screens/Overview/index.tsx"
related_targets: []
---

# Home Overview: surface brief

- **Mode:** Operate. Everyday surface: see one asset's money and act on it (send, receive, Lightning).
- **World:** established (DESIGN.md, "The Quiet Instrument"; the auth zone's Geist display and the Deboss Rule). Home continues it after unlock (critique F25).
- **Audience:** self-custody holders paying and getting paid over Lightning from a phone, in short sessions; a small expert group (PRODUCT.md Users).

## Job and proof
- Read the selected asset's balance in one unit, what part sits in the wallet and what part in Lightning, and act: Send, Receive, Top up, Withdraw.
- Proof is the real money model (lightning research, 22 Dec 2026): `Holding.total` = wallet + Lightning (channel + node on-chain + moving); Can send / Can receive come only from active channels; Close channel returns funds to the node wallet, not the phone.

## Confirmed decisions (owner, 22 Dec 2026)
- Lead problem: the Lightning mechanism off everyday screens (critique F3, F6, F9), shown as money and actions instead.
- Lightning stays first-class on Home when it is on; deep node tools stay in Settings. There is no way to turn Lightning off (code has Enable only).
- Assets: dozens per account (multichain: Liquid, Bitcoin, later Solana and Ethereum). The selected asset drives everything below it; a carousel-like selector stays, plus a quick jump for many assets.
- No fiat prices for now: never sum different assets. The hero is one asset's total (native + Lightning) in that asset's unit.
- Channels: opened once per chain + asset at the start; closed in an emergency. Close channel must be findable, never loud on Home.
- Money flows (Send, Receive, Lightning moves, Payment) open full screen without the tab bar (critique F11).
- Avatars: DiceBear CC0 styles (`@dicebear/core` + per-style JSON, rendered with `react-native-svg` `SvgXml`); the user picks the style in Settings. For accounts, dapps, recipients, and issued assets without a logo; known assets keep real logos.
- Fee balance (issued-asset Lightning): an allowance. When an action needs more than the fee balance holds, the app tops it up in the same flow from the node's Lightning wallet, shown and editable on the review (amount prefilled), never a separate chore.

## Signature move
The liquidity groove: a channel and a balance split drawn as a groove pressed into the surface (The Deboss Rule), filled from the left: wallet vs Lightning on the balance, can send vs can receive on the channel. Charts only within one asset's unit.

## States
Loading, holdings load failed, network syncing / sync failed, amounts hidden, Lightning off, node connecting / starting / waking / failed / offline, no channel, channel opening / active / closing / offline, several channels, activity empty / failed / pending.

## Layout (owner picks, rounds C to E, sketches in `.impeccable/mocks/decision/home-overview/`)
- Header: account (avatar + name), connected dapps, scan. No asset controls in the header.
- Asset trigger above the arc: square asset icon, symbol, name, chevron down; the whole row is one trigger that opens the asset search sheet (search, chain and Lightning filters).
- Hero: a half-ring gauge (wallet ink, Lightning accent, on a pressed track) with the amount and symbol inside it; "In wallet / In Lightning" and "Updated" under it.
- The gauge is a carousel: swipe between assets; neighbouring slides peek at the edges, ride higher and tilt in, so the carousel reads as a wheel (parallax).
- Send | Receive: one ink capsule (Foreground: black by day, white at night), not two blue pills.
- Lightning card: a pressed status key on the left (Active, Opening, No channel, Offline) with its label under it, the can-send / can-receive groove with labels under it, a chevron; the card opens the asset's Lightning page, where Move (Top up and Withdraw as one move with a direction) and the channel live.
- Activity: a card with "Activity" and a chevron in its head and the newest rows; the same rows, in the same order, as the Activity page, so the card opens the page with a shared element transition.
- Carousel cue (round F, owner pick F3): no peeking neighbours. One row above the asset trigger, space-between: "Updated … · eye" on the left, the pager on the right. The pager shows a window of five dots and shrinks the edge dots when more assets lie beyond.

## Direction contract
- **THESIS:** Home reads one asset like an instrument: a pressed half-ring gauge splits its total into wallet and Lightning, with the amount inside it. It refuses the category default of a balance card over two blue pills.
- **OWN-WORLD:** The Quiet Instrument: zinc ground and surface cards, one ink capsule (Foreground), Current Blue only for Lightning parts and links, Geist numerals for amounts, and the pressed groove of The Deboss Rule for every split (gauge, channel).
- **STORY:** The user sees which asset is selected, its total, how much sits in Lightning, and whether the channel works; sends or receives in one tap; swipes or opens the asset sheet to change asset; opens the Lightning page or the Activity page for more.
- **FIRST VIEWPORT:** Header (account pill, dapps, scan). A row: "Updated" left, pager right. The asset trigger centred (icon, symbol, name, chevron). The half-ring gauge, the amount and symbol inside it, "In wallet / In Lightning" under it. The Send | Receive ink capsule. The Lightning card (status key, groove, labels, chevron top right). The Activity card with three rows, above the tab bar.
- **FORM:** structure 3 of 7 (dealt; lead was 4), evolved over rounds C to F with the owner; seed:1fd7e21b574b9d73.
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Round 2: the asset's page and Lightning on the gauge (owner, 22 Dec 2026)
Sketches: `.impeccable/mocks/decision/sheets/` (critique snapshots of the old asset and transaction sheets in `.impeccable/critique/`).
- The asset sheet and the transaction sheet go away. The asset gets a page (A1 + B1): its identity, fact chips, total and split, and three tabs, Activity | About | Lightning. The transaction gets a page (T1) that the Activity row grows into.
- Three doors, three tabs: the gauge opens About; the Lightning status pill opens Lightning; the Activity card's head opens Activity.
- Head: icon, name, a copy button beside the name that copies the asset ID ("Copy asset ID", toast "Asset ID copied"); explorer in the nav bar.
- Fact chips (C2 + dash): one 44 pt pill per fact with a 34 pt pressed mark (seal Listed, network, coin Native, ruler decimals) and an (i) at its end; the test network's chip has a dashed outline instead of a fill. A tap anywhere on a chip opens a heroui Popover with the mark, a title and one or two sentences. Draft copy in the sketch.
- About keeps the deeper facts (full ID, issuer and its domain, issuance) where they exist.
- Lightning tab: the channel's state, what it can send and receive, one Move, settings (fee allowance in the asset's unit, automatic fee top-up), Close channel as a quiet danger row with a confirmation. It replaces the batch 3 Lightning page.
- Home Lightning (E2): the Lightning card goes away. The gauge gets an inner arc for the channel: what it can send solid Current Blue, what it can receive dashed (room, not money). A pressed status pill inside the gauge above the amount names the state (tone, mark, label, chevron). The legend's second line is "Can send / Can receive", or the state's sentence instead, so the capsule never moves.
- States (sketch `f-states.png`): Active (filled zap, live arc); Opening (warning spinner, send dashed in the waiting tone); Setting up, Connecting, Waking (warning spinner, empty inner track, the wait sentence); Idle (muted, empty track, "wakes when you use Lightning"); Offline (danger, the last arc at 30%, the failure sentence); No channel (muted, empty track, "Open a channel…"); Loading (muted spinner, empty track, a line skeleton); Unavailable (muted, empty track, "Couldn't load your channels."). Amounts hidden: no split on either arc, stars in the legend.
- The pill's press target is at least 44 pt (hit slop); for VoiceOver it is a button "Lightning, <state>" with the hint "Opens the asset's Lightning". The gauge's own label reads both arcs.

## Superseded (23 Dec 2026)
The asset page's Lightning, the three-part split, Home's gauge legend words, the doors, and the Move page are specified in `home-asset-lightning.md`; it replaces this brief's "Round 2" Lightning tab bullet, the D1 doors note, the "Can send / Can receive" legend and the Move with a direction.

## Build notes
- Round 2 is built (23 Dec 2026): `/asset` with its tabs, `/transaction`, `/lightning/[chainId]/move` (Top up and Withdraw as one page with a direction), E2 on Home. The Lightning card and both sheets are gone.
- Not built, needs wallet-core: a From/To counterparty on the transaction page (`ActivityEntry` carries no address); the automatic fee top-up allowance (only the fee balance row ships).
- Round 3 (owner, 23 Dec 2026, sketches `g1`, `g1b`): no About tab. Everything it said was the head again (network, registry, decimals, ID, explorer). Tabs Activity | Lightning only with Lightning, none without. The full ID moves into an Unlisted chip's popover; a listed issued asset gets its issuer's domain as a chip. The head drops its "{symbol} on {network}" subtitle.
- Doors (owner, D1, sketch `h-doors`): the gauge and the Activity card's head both open the asset's page. The page gets no Send / Receive of its own (K3 declined): Home's capsule is where money moves.
- The header stays native iOS chrome (DESIGN.md); the account avatar waits for a raster the native menu can show.

## Open decisions
- Test-network marker on Home (PRODUCT.md open decision).
- Fee balance is not in the card total today; with the allowance model it stays out of the hero and shows only on issued-asset Lightning actions.
