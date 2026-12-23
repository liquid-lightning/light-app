# Wallet plan: philosophy, flow, screens

What the app is, how a person moves through it, and the order of work after `129d039`. The flow
comes first; hardening waits in the backlog at the end, behind one gate: before real money.

## Philosophy (confirmed)

**The money is one, the roads are many.** A person says what, how much and to whom. The app finds
the road (the network), and shows which one it took.

1. **A token, not a network.** Home and every form start from the token. A network is where a part
   of it lies.
2. **Ask only what the app cannot know.** An address or an invoice already names its network. When
   receiving, only the person knows where it comes from, so there the app asks.
3. **Two honest numbers.** How much there is, and how much can be sent now. When they differ, the
   reason is next to them.
4. **Depth on demand.** What do I have (Home) → where is it (token) → how does it work there
   (channels, node) → expert tools (Settings). No level shows the next one's words.
5. **One place per job.** One scanner, one Send, one Receive, one list of tokens.
6. **Trust is visible.** Who issued the token and who holds the money are said where it matters.

## Flow (confirmed)

- **Home**: what I have. The carousel with the arc; the token list is a visible place, with Other
  tokens inside it. The header keeps the scanner and dapps; the network switcher is gone.
- **Token**: where it is. The total, its parts by network, activity. The built Lightning tab, node
  sheet and channel page stay: they are the depth of one network.
- **Scanner**: one for everything. An address, an invoice or a payment link opens Send filled in; a
  dapp code opens the connection.
- **Send**: token → recipient → amount → review → result. The network comes from the recipient. A
  scan starts at the recipient and names the token itself.
- **Receive**: token → where it will come from → QR. One network: straight to the QR.
- **Money in the wrong place**: there is enough of the token, but on another network. The app says
  so and offers the way (open a channel, move to the wallet) with its steps and fee. It never moves
  money silently.
- **Dapp request**: who asks, on which network, what leaves; then a link to the transaction.
- **Settings**: networks on/off, the test mode, the node's expert tools.

## Decisions (confirmed)

### Tokens

- One token, its networks inside. Lightning is, for the person, one more network of the token.
- We keep the list that merges. An entry is a token, its ID on each network, and the issuer's own
  page that says so. Tokens merge by `network + token ID`, never by name.
- BTC and L-BTC are different tokens: L-BTC is the Liquid federation's obligation. A copy issued by
  a bridge is not the issuer's token. Test networks never mix with main ones.
- The list decides merging and the seal, not what may be held or sent.

| Trust                                            | Shown as                                          | Lives in                                     |
| ------------------------------------------------ | ------------------------------------------------- | -------------------------------------------- |
| In our list                                      | Seal, networks inside                             | Home and the token list                      |
| Named by its network's registry, not in our list | Name, network, issuer's domain, no seal           | Home; a copy of a known ticker: Other tokens |
| Unknown                                          | Short ID, a warning, raw units (decimals unknown) | Other tokens                                 |
| Any of these, spent to the last unit             | As before, with a zero total and its history      | Other tokens, never "new"                    |

- An unlisted token that arrives on its own goes to Other tokens; Home only notes "+1 new token". A
  token the person added goes to Home at once.
- Any token can be pinned to Home or hidden. Hiding is visual: dapps address tokens by ID, so
  signing never depends on it.
- A foreign token with a listed token's symbol says so: "Named like USDt, but a different token".

### Networks

- No network switcher in the header. All enabled networks show at once; the token list filters by
  network. Settings → Networks turns each on or off.
- Test networks are a mode: either real money or test money, with a constant mark on Home. The mode
  changes what is shown, never a connected dapp.
- A network is what its chain ID says (the genesis block), never what its settings claim. An
  unknown one works, is marked Custom, and its coins never merge with anything.

### Dapps

- The dapp owns its network: it proposes networks on connect and names one in every request
  (CAIP-25, CAIP-27). Browsing in the wallet never moves it.
- `chainChanged` stays in the approved events, because a dapp may require it, but is not sent when
  the person browses networks.
- Later, for Ethereum: a current network kept per dapp, `chainChanged` sent when that one changes
  (EIP-1193).

## Decided after the critique of 23 Dec 2026 (confirmed)

The critique is in `.impeccable/critique/`, the boards are `chain-{have,token,nets,scan,dapp,btn}`. Where
this section differs from the decisions above, it replaces them.

- **Home stays as built.** No token strip or card: the carousel and the asset list already pick a token.
- **The list of known assets is for trust, not for merging.** No token lives on two of our networks
  today; Liquid and Lightning already add up. An entry is an asset ID on its network. In the list:
  Verified. In the network's registry only: Listed, without a green seal. In neither: Unlisted.
- **Home shows** native coins, assets our list or the registry names, and those the person chose.
  (Changed on 23 Dec after the build: with our list alone, every real token but USDt left Home.)
  A copy of a known ticker is not shown there even when the registry names it. The rest wait under Other
  tokens in the asset list, and the asset trigger counts the new ones.
- **One Mainnet / Testnet switch** in Settings → Networks instead of networks on and off. On Testnet the
  person also picks which test network each family uses. Home carries a Testnet mark.
- **One scanner** for an address, an invoice and a WalletConnect link. An address of the other family
  switches the asset in Send.
- **Dapp request:** a dashed chip for a test network, icons for assets, details folded. For a dapp that
  fails verification, Reject is the main button. The result reads like the wallet's transaction page.
- **The main button is ink everywhere.** Current Blue means Lightning, links and selection.
- **The node's parameters move to an expert screen** in Settings → Lightning → Advanced: retry time,
  maximum delay, partial amount and layers for a payment; label, CLTV, fallback address, preimage and
  private channels for an invoice. Send and Receive stay without them.

Needs core: switching both families at once without `chainChanged` to dapps, the chain ID in dapp
requests, a sync error kept beside saved amounts. Needs a native build: open L-BTC coins only.

Built in this order: open L-BTC coins → button colour → Networks and the Testnet mark → known assets,
Home and Other tokens → scanner and Send → dapp requests with their stories → the expert Lightning
pages. The screens were compared with the boards on a simulator, in both themes.

## Order of work

1. **Draw the whole chain at once**, light and dark: Home → token list and
   Other tokens → token (listed, unknown, false USDt) → Receive → Send → money in the wrong place →
   activity → dapp request → Settings → Networks. Approved before any screen is built.
   The direction is approved as the base. The states it may show, with their source in the code and
   their texts, are in [wallet-cases.md](wallet-cases.md); the first drawings of the hard cases were
   rejected and are redrawn from it. Sketches: `.impeccable/mocks/decision/sheets/chain.html` (local,
   ignored by git), boards `chain-*-{light,dark}.png`. Tokens on Home as a strip, unless the owner
   picks the card.
2. **Core, only what the flow stands on**: the token list and three levels of trust; pinned and
   hidden tokens; holdings over all enabled networks; networks on/off and the test mode.
3. **Screens**: one view of a token everywhere → Networks → Home and the token list (the switcher
   goes away here) → token → Receive → Send → activity and dapp requests.
4. **Check and record**: Phone with a live node, a dapp over QR, Android; then the app map.

## Backlog

This repository is public: findings are named by ID only. The details are in `tmp/audit/` on the
maintainer's machine, which git ignores.

**Gate: before a release with real money.**

- App lock: T1, T2, T6.
- Open (explicit) L-BTC coins cannot be sent.
- What a dapp's request shows and keeps: D1, D2, D3, D4, D7.
- Payments with an unknown outcome: M1, M2, M4, M5, M10, M11.
- Token amounts and payment links: T5/M7, M6.
- Lightning backup and removal: M3, T4.
- Update signing (needs an owner for the key) and app files: T3, T7.
- Our web dapp proposes networks it does not support; WalletConnect settings for production: T9.

**Later.** M8 (speed up a Bitcoin payment), M9 and D6 (price of a swap payment), M12 (new receive
address each time), D5, D8, T8, three untrue texts, the smaller Home items at the end of
`.impeccable/surfaces/home-asset-lightning.md`, Ethereum, adding a token by contract address.

### When the native part is touched

TypeScript ships over the air; a native change needs a new build. So all of it goes in one build:

- Liquid: open coins, choosing coins, contract coins, burning.
- Bitcoin: spent coins read from the wallet's own data, choosing coins, speeding up a send-all.
- Lightning: whether a failed call reached the service, a payment's limit, recovery calls.
- App config: files closed to other apps, update signing.

Rules: native gives mechanisms and TypeScript decides; building blocks and optional fields instead
of one function per case; return facts, not conclusions; a host test for each block; no code for
chains we do not have.
