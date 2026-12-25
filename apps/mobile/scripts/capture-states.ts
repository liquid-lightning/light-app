/**
 * The states a story reaches only through input (a shown phrase, a wrong passcode), which
 * the screenshot run (`capture-stories.ts`) reaches with the steps listed here. Each one is
 * captured as `<story id>--<name>`, from the story freshly mounted.
 */

/** A tap on the element an agent-device selector names; `settle` waits for the screen to go quiet after it. */
type PressStep = { press: string; settle?: boolean }
/**
 * A tap on the element whose text contains this, for elements whose accessibility label
 * also holds something that changes from run to run (a row's relative date).
 */
type TapTextStep = { tapText: string }
/** Waits until an element with exactly this text shows, for an overlay that opens late. */
type WaitStep = { waitFor: string }
/** Text typed into the field an agent-device selector names, replacing what it holds. */
type FillStep = { fill: string; text: string }

export type CaptureStep = PressStep | TapTextStep | WaitStep | FillStep

export type CaptureState = {
  name: string
  steps: CaptureStep[]
  /**
   * The state shows for a moment after the last step, then the screen moves on (a wrong
   * entry turns red, then clears): it is caught in a burst of screenshots right after it.
   */
  transient?: boolean
}

/** Taps the keys of a number pad, one after the other. */
const keys = (digits: string): CaptureStep[] =>
  [...digits].map(digit => ({ press: `label="${digit}"` }))

const showRecoveryPhrase: CaptureStep = { press: 'label="Show phrase"', settle: true }

const USDT_AMOUNT = 'label="Amount (USDt)" editable=true'
const CONTINUE: CaptureStep = { press: 'label="Continue"', settle: true }
const SEND: CaptureStep = { press: 'label="Send 25 USDt"', settle: true }

/** From a filled in recipient to the review of 25 USDt. */
const toReview: CaptureStep[] = [CONTINUE, { fill: USDT_AMOUNT, text: '25' }, CONTINUE]

const LBTC_AMOUNT = 'label="Amount (L-BTC)" editable=true'

/** From the node's Send to the amount, and on to the review of 0.0002 L-BTC. */
const toNodeAmount: CaptureStep[] = [
  {
    // A multi-line field reads its placeholder after its name.
    fill: 'label="Recipient Address" editable=true',
    text: 'tex1qg3m8n2p4q6r8s0t2u4v6w8x0y2z4a6b8c0d2e4',
  },
  CONTINUE,
]
const toNodeReview: CaptureStep[] = [
  ...toNodeAmount,
  { fill: LBTC_AMOUNT, text: '0.0002' },
  CONTINUE,
]

/** From the destination to the route's amount and limits. */
const toRouteDetails: CaptureStep[] = [
  {
    fill: 'label="Destination Node ID" editable=true',
    text: '02f1a8c87607f415c8f22c00593002775941dea48869ce23096af27b0cfdcc0b69',
  },
  CONTINUE,
]

/** The total of a token on several networks unfolds to them. */
const UNFOLD: CaptureStep = { press: 'label="8 networks"', settle: true }

const createInvoice: CaptureStep[] = [
  { fill: USDT_AMOUNT, text: '10' },
  { press: 'label="Create invoice"', settle: true },
]

export const CAPTURE_STATES: Record<string, CaptureState[]> = {
  'onboarding-screens-createphrase--default': [
    { name: 'shown', steps: [{ press: 'label="Show phrase"' }] },
  ],
  'onboarding-screens-importphrase--default': [
    { name: 'invalid-word', steps: [{ fill: 'label="Word 1"', text: 'xyzzy' }] },
  ],
  'local-auth-screens-setpasscode--default': [
    { name: 'typing', steps: keys('123412') },
    { name: 'mismatch', steps: keys('12341235'), transient: true },
  ],
  // The passcode is 1234.
  'local-auth-screens-lockscreen--passcode': [
    { name: 'typing', steps: keys('123') },
    { name: 'wrong', steps: keys('1239'), transient: true },
    { name: 'tries-left', steps: keys('1239') },
  ],
  'app-screens-settings-screens-wallet--with-passcode': [
    { name: 'confirm', steps: [showRecoveryPhrase] },
    { name: 'confirm-wrong', steps: [showRecoveryPhrase, ...keys('9999')], transient: true },
    { name: 'confirm-tries-left', steps: [showRecoveryPhrase, ...keys('9999')] },
  ],
  'app-screens-settings-screens-wallet--default': [
    { name: 'confirm', steps: [showRecoveryPhrase] },
    // The only phrase: its removal is the app's reset.
    { name: 'reset', steps: [{ tapText: 'Remove phrase' }, { waitFor: 'Reset app?' }] },
    {
      name: 'reset-typed',
      steps: [
        { tapText: 'Remove phrase' },
        { waitFor: 'Reset app?' },
        { fill: 'label="Type RESET to confirm" editable=true', text: 'RESET' },
      ],
    },
  ],
  'app-screens-settings-screens-wallet--one-of-several-with-lightning': [
    { name: 'remove', steps: [{ tapText: 'Remove phrase' }, { waitFor: 'Remove Phrase 1?' }] },
  ],
  'app-screens-settings-screens-networks-list--default': [
    { name: 'protocol', steps: [{ tapText: 'Add network' }, { waitFor: 'Protocol' }] },
  ],
  'app-screens-settings-screens-root--passcode-and-biometrics': [
    {
      name: 'authentication',
      steps: [{ tapText: 'Authentication' }, { waitFor: 'Sheet Grabber' }],
    },
    { name: 'auto-lock', steps: [{ tapText: 'Auto-lock' }, { waitFor: '30 mins' }] },
    { name: 'avatar-style', steps: [{ tapText: 'Avatar style' }, { waitFor: 'Constellation' }] },
  ],
  'app-screens-settings-screens-root--default': [
    {
      name: 'authentication',
      steps: [{ tapText: 'Authentication' }, { waitFor: 'Sheet Grabber' }],
    },
  ],
  'app-screens-settings-screens-accounts--several-phrases': [
    {
      name: 'add-account',
      steps: [{ press: 'label="Add account"' }, { waitFor: 'Name (optional)' }],
    },
  ],
  'app-screens-settings-screens-accounts--five-phrases': [
    {
      name: 'third-open',
      steps: [{ press: 'label="Phrase 3, Imported account, Account 2, Account 3"', settle: true }],
    },
  ],
  'app-screens-settings-screens-importphrase--default': [
    { name: 'invalid-word', steps: [{ fill: 'label="Word 1"', text: 'xyzzy' }] },
  ],
  'app-screens-settings-screens-account-overview--lightning-on': [
    {
      name: 'rename',
      steps: [{ press: 'label="Rename account"' }, { waitFor: 'Account name' }],
    },
    { name: 'remove', steps: [{ tapText: 'Remove account' }, { waitFor: 'Remove Account 1?' }] },
  ],
  'app-screens-settings-screens-account-overview--lightning-off-several': [
    { name: 'turn-on', steps: [{ tapText: 'Turn on' }, { waitFor: 'Turn on Lightning' }] },
    {
      name: 'turn-on-confirm',
      steps: [
        { tapText: 'Turn on' },
        { waitFor: 'Liquid' },
        { press: 'role="button" label="Turn on Lightning"' },
        { waitFor: '1' },
      ],
    },
    // One network turned on: the sheet closes with a toast.
    {
      name: 'turn-on-done',
      steps: [
        { tapText: 'Turn on' },
        { waitFor: 'Liquid' },
        { press: 'role="button" label="Turn on Lightning"' },
        { waitFor: '1' },
        ...keys('1234'),
        { waitFor: 'Lightning is on' },
      ],
    },
    // Both: the one that failed stays in the sheet.
    {
      name: 'turn-on-failed',
      steps: [
        { tapText: 'Turn on' },
        { waitFor: 'Liquid' },
        { press: 'label="Liquid Testnet"', settle: true },
        { press: 'role="button" label="Turn on Lightning"' },
        { waitFor: '1' },
        ...keys('1234'),
        { waitFor: 'Custody' },
      ],
    },
    {
      name: 'custody',
      steps: [
        { press: 'label="Custody"' },
        { waitFor: 'Your wallet keys never leave this phone.' },
      ],
    },
  ],
  'app-screens-settings-screens-account-lightning-list--default': [
    { name: 'turn-on', steps: [{ tapText: 'Turn on' }, { waitFor: 'Turn on Lightning' }] },
  ],
  'app-screens-settings-screens-account-lightning-overview--node-failed': [
    {
      name: 'recreate',
      steps: [
        { tapText: 'Delete and create a new node' },
        { waitFor: 'Delete and create a new node?' },
      ],
    },
  ],
  'app-screens-settings-screens-account-connecteddapps-item--several-families': [
    { name: 'accounts', steps: [{ tapText: 'Accounts' }, { waitFor: 'Choose accounts' }] },
    { name: 'default-account', steps: [{ tapText: 'Default account' }, { waitFor: 'Savings' }] },
  ],
  'app-screens-settings-screens-account-connecteddapps-item--many-accounts': [
    { name: 'accounts', steps: [{ tapText: 'Accounts' }, { waitFor: 'Choose accounts' }] },
  ],
  // The header's menus are native on iOS: nothing but a tap opens them.
  'app-screens-home-screens-overview--default': [
    { name: 'account-menu', steps: [{ press: 'label="Account"', settle: true }] },
    // The asset above the gauge opens the list of every asset.
    {
      name: 'asset-search',
      steps: [{ tapText: 'Liquid Bitcoin' }, { waitFor: 'Assets' }],
    },
  ],
  'app-screens-home-screens-overview--five-phrases': [
    { name: 'account-menu', steps: [{ press: 'label="Account"', settle: true }] },
  ],
  // Tokens anyone could have sent, apart from the expected ones.
  'app-screens-home-screens-overview--other-tokens': [
    {
      name: 'asset-search',
      steps: [{ tapText: 'Liquid Bitcoin' }, { waitFor: 'Other tokens' }],
    },
    {
      name: 'search-by-id',
      steps: [
        { tapText: 'Liquid Bitcoin' },
        { waitFor: 'Assets' },
        { fill: 'label="Search assets"', text: '4d8e1c5b' },
      ],
    },
    {
      name: 'search-empty',
      steps: [
        { tapText: 'Liquid Bitcoin' },
        { waitFor: 'Assets' },
        { fill: 'label="Search assets"', text: 'dogecoin' },
      ],
    },
  ],
  // The spent token stays listed at zero; the hidden one only shows once asked for.
  'app-screens-home-screens-overview--spent-and-hidden-tokens': [
    {
      name: 'hidden-shown',
      steps: [
        { tapText: 'Liquid Bitcoin' },
        { waitFor: 'Assets' },
        // Narrowed, so the button is in view.
        { fill: 'label="Search assets"', text: 'axion' },
        { press: 'label="Show hidden: 1"', settle: true },
      ],
    },
    {
      name: 'spent',
      steps: [
        { tapText: 'Liquid Bitcoin' },
        { waitFor: 'Assets' },
        { fill: 'label="Search assets"', text: 'usdt' },
      ],
    },
  ],
  // The code in view is an address: Send asks what to send to it, with Home under it.
  'app-screens-home-screens-scan--address-from-home': [
    { name: 'scanned', steps: [{ press: 'label="Scan"' }, { waitFor: 'Assets' }] },
  ],
  // The total unfolds to its networks; each opens its sheet, the rest a list of theirs.
  'app-screens-home-screens-asset--several-networks': [
    { name: 'open', steps: [UNFOLD] },
    {
      name: 'network',
      steps: [UNFOLD, { tapText: 'Liquid' }, { waitFor: 'Liquid · 45 USDt' }],
    },
    {
      name: 'network-lightning-off',
      steps: [UNFOLD, { tapText: 'Arbitrum' }, { waitFor: 'Arbitrum · 12 USDt' }],
    },
    {
      name: 'more',
      steps: [UNFOLD, { tapText: '5 more networks' }, { waitFor: 'Networks · 136 USDt' }],
    },
    // Lightning on two networks: which node first.
    { name: 'nodes', steps: [{ tapText: 'On node' }, { waitFor: 'On your nodes · 5 USDt' }] },
    {
      name: 'node',
      steps: [
        { tapText: 'On node' },
        { waitFor: 'On your nodes · 5 USDt' },
        { tapText: 'Liquid node' },
        { waitFor: 'On your Liquid node · 5 USDt' },
      ],
    },
  ],
  'app-screens-home-screens-asset--several-networks-one-failed': [
    { name: 'open', steps: [{ press: 'label="Couldn\'t sync, 8 networks"', settle: true }] },
  ],
  'app-screens-home-screens-asset--four-networks': [
    { name: 'open', steps: [{ press: 'label="4 networks"', settle: true }] },
  ],
  'app-screens-home-screens-asset--several-networks-lightning': [
    {
      name: 'open-on',
      steps: [{ tapText: 'Open a channel' }, { waitFor: 'Open a channel on' }],
    },
  ],
  'app-screens-home-screens-asset--node-transaction': [
    {
      name: 'details',
      steps: [{ tapText: 'Node on-chain' }, { waitFor: 'Transaction' }],
    },
  ],
  // An unknown outcome can be cleared, once its consequence is confirmed.
  'app-screens-home-screens-asset--unresolved-offer': [
    {
      name: 'clear-confirm',
      steps: [{ tapText: 'Podcast tip' }, { waitFor: 'Clear this payment?' }],
    },
  ],
  'dapp-request-screens-dapprequest--connect-many-accounts': [
    { name: 'accounts', steps: [{ tapText: 'Choose accounts' }, { waitFor: 'Phrase 2' }] },
  ],
  'dapps-screens-item--unverified': [
    {
      name: 'disconnect-confirm',
      steps: [{ tapText: 'Disconnect' }, { waitFor: 'Disconnect market.example.org?' }],
    },
  ],
  // Each fact chip explains itself in a popover; the copy button beside the name copies the ID.
  'app-screens-home-screens-asset--default': [
    {
      name: 'native-popover',
      steps: [{ press: 'label="Native, more info"', settle: true }],
    },
    {
      name: 'network-popover',
      steps: [{ press: 'label="Liquid Testnet, more info"', settle: true }],
    },
    { name: 'copied-toast', steps: [{ press: 'label="Copy asset ID"', settle: true }] },
  ],
  'app-screens-home-screens-asset--unlisted-asset': [
    {
      name: 'unlisted-popover',
      steps: [{ press: 'label="Unlisted, more info"', settle: true }],
    },
  ],
  // What the app's own list and the registry each vouch for.
  'app-screens-home-screens-asset--listed-asset': [
    { name: 'listed-popover', steps: [{ press: 'label="Listed, more info"', settle: true }] },
  ],
  'app-screens-home-screens-asset--verified-asset': [
    { name: 'verified-popover', steps: [{ press: 'label="Verified, more info"', settle: true }] },
    {
      name: 'issuer-popover',
      steps: [{ press: 'label="tether.to, more info"', settle: true }],
    },
  ],
  // "On node" in the split opens what the node holds.
  'app-screens-home-screens-asset--lightning-tab': [
    {
      name: 'node-sheet',
      steps: [{ tapText: 'On node' }, { waitFor: 'On your node · 0.0005 L-BTC' }],
    },
  ],
  'app-screens-home-screens-asset--lightning-tab-issued-asset': [
    { name: 'node-sheet', steps: [{ tapText: 'On node' }, { waitFor: 'On your node · 5 USDt' }] },
  ],
  // Closing asks first, and whether the money goes on to the wallet.
  'app-screens-home-screens-lightning-channel--default': [
    {
      name: 'technical-details',
      steps: [{ press: 'label="Technical details"', settle: true }],
    },
    {
      name: 'close-confirm',
      steps: [{ tapText: 'Close channel' }, { waitFor: 'Close Channel 1?' }],
    },
  ],
  'app-screens-home-screens-lightning-move--to-wallet': [
    { name: 'max', steps: [{ press: 'label="Max"', settle: true }] },
    { name: 'too-much', steps: [{ fill: 'label="Amount (L-BTC)"', text: '0.5' }] },
  ],
  // More than the channels have room for: how much they have, and what makes more.
  'app-screens-home-screens-receive--invoice': [
    { name: 'above-limit', steps: [{ fill: USDT_AMOUNT, text: '40' }] },
    { name: 'created', steps: createInvoice },
  ],
  'app-screens-home-screens-receive--invoice-paid': [{ name: 'paid', steps: createInvoice }],
  'app-screens-home-screens-receive--invoice-expired': [{ name: 'expired', steps: createInvoice }],
  // A held transaction releases only after its confirmation.
  'app-screens-home-screens-transaction--held-signed-not-sent': [
    {
      name: 'release-confirm',
      steps: [{ tapText: 'Release coins' }, { waitFor: 'Release the coins?' }],
    },
  ],
  'app-screens-home-screens-send--default': [
    { name: 'asset-picker', steps: [{ tapText: 'Liquid Bitcoin' }, { waitFor: 'Assets' }] },
  ],
  // The recipient is filled in; the steps after it are one press each.
  'app-screens-home-screens-send--to-address': [
    { name: 'amount', steps: [CONTINUE] },
    { name: 'not-enough', steps: [CONTINUE, { fill: USDT_AMOUNT, text: '75' }] },
    { name: 'review', steps: toReview },
    { name: 'fee-speed', steps: [...toReview, { tapText: 'Fee speed' }, { waitFor: '26 sats' }] },
    { name: 'sent', steps: [...toReview, SEND, { waitFor: 'Done' }] },
  ],
  'app-screens-home-screens-send--unknown-address': [{ name: 'issue', steps: [CONTINUE] }],
  'app-screens-home-screens-send--fee-shortage': [{ name: 'short', steps: toReview }],
  'app-screens-home-screens-send--outcome-unknown': [
    { name: 'unknown', steps: [...toReview, SEND, { waitFor: 'Try again' }] },
  ],
  'app-screens-home-screens-send--lightning-invoice': [{ name: 'review', steps: [CONTINUE] }],
  'app-screens-home-screens-receive--native-invoice': [
    { name: 'expiry', steps: [{ press: 'label="Expiry, 7 days"' }, { waitFor: '30 days' }] },
  ],
  'app-screens-home-screens-send--lightning-invoice-expired': [
    { name: 'review', steps: [CONTINUE] },
  ],
  'app-screens-home-screens-send--lightning-invoice-too-large': [
    { name: 'review', steps: [CONTINUE] },
  ],
  'app-screens-home-screens-send--lightning-invoice-balances-hidden': [
    { name: 'review', steps: [CONTINUE] },
    { name: 'with-token', steps: [CONTINUE, { tapText: 'Through the swap service' }] },
  ],
  'app-screens-home-screens-send--lightning-invoice-any-amount': [
    { name: 'amount', steps: [CONTINUE] },
    { name: 'above-limit', steps: [CONTINUE, { fill: LBTC_AMOUNT, text: '0.5' }] },
    { name: 'review', steps: [CONTINUE, { fill: LBTC_AMOUNT, text: '0.0002' }, CONTINUE] },
    {
      name: 'max-fee',
      steps: [
        CONTINUE,
        { fill: LBTC_AMOUNT, text: '0.0002' },
        CONTINUE,
        { tapText: 'Maximum fee' },
        { waitFor: 'Save' },
      ],
    },
  ],
  'app-screens-home-screens-send--lightning-offer': [{ name: 'review', steps: [CONTINUE] }],
  'app-screens-home-screens-send--lightning-offer-any-amount': [
    { name: 'review', steps: [CONTINUE, { fill: LBTC_AMOUNT, text: '0.0002' }, CONTINUE] },
  ],
  // From the node to an address, step by step.
  'app-screens-home-screens-lightning-node-send--to-address': [
    { name: 'amount', steps: toNodeAmount },
    { name: 'review', steps: toNodeReview },
    {
      name: 'fee-speed',
      steps: [...toNodeReview, { tapText: 'Fee speed' }, { waitFor: 'Urgent, Next block' }],
    },
    {
      name: 'max',
      steps: [...toNodeAmount, { press: 'label="Max"', settle: true }, CONTINUE],
    },
    {
      name: 'sent',
      steps: [
        ...toNodeReview,
        { press: 'label="Send 0.0002 L-BTC"', settle: true },
        { waitFor: 'Done' },
      ],
    },
  ],
  'app-screens-home-screens-lightning-node-send--issued-asset': [
    { name: 'amount', steps: toNodeAmount },
    { name: 'review', steps: [...toNodeAmount, { fill: USDT_AMOUNT, text: '2' }, CONTINUE] },
  ],
  'app-screens-home-screens-lightning-node-send--no-fee-balance': [
    { name: 'amount', steps: toNodeAmount },
  ],
  'app-screens-home-screens-lightning-node-send--refused': [
    {
      name: 'failed',
      steps: [...toNodeReview, { press: 'label="Send 0.0002 L-BTC"', settle: true }],
    },
  ],
  'app-screens-settings-screens-account-lightning-advanced-history--default': [
    { name: 'transaction', steps: [{ tapText: 'Sent USDt' }, { waitFor: 'Transaction' }] },
  ],
  'app-screens-settings-screens-account-lightning-advanced-custompayment--any-amount-invoice': [
    { name: 'amount', steps: [CONTINUE] },
    { name: 'review', steps: [CONTINUE, { fill: LBTC_AMOUNT, text: '0.0002' }, CONTINUE] },
  ],
  'app-screens-settings-screens-account-lightning-advanced-routecheck--default': [
    { name: 'details', steps: toRouteDetails },
    { name: 'from', steps: [...toRouteDetails, { tapText: 'This node' }, { waitFor: 'Save' }] },
    {
      name: 'max-fee',
      steps: [...toRouteDetails, { tapText: 'Maximum fee' }, { waitFor: 'Save' }],
    },
    { name: 'layers', steps: [...toRouteDetails, { tapText: '2 selected' }, { waitFor: 'Save' }] },
    {
      name: 'found',
      steps: [
        ...toRouteDetails,
        { press: 'role="button" label="Check route"', settle: true },
        { waitFor: 'Change details' },
      ],
    },
  ],
  'app-screens-home-screens-send--lightning-token-invoice': [{ name: 'review', steps: [CONTINUE] }],
  'app-screens-home-screens-send--several-networks': [
    { name: 'search', steps: [{ fill: 'label="Search networks"', text: 'sol' }] },
    { name: 'picked', steps: [{ tapText: 'Ethereum' }, { waitFor: 'Recipient' }] },
    { name: 'picked-plain', steps: [{ tapText: 'Arbitrum' }, { waitFor: 'Recipient' }] },
  ],
  'app-screens-home-screens-send--several-networks-address': [
    { name: 'amount', steps: [CONTINUE] },
  ],
  'app-screens-home-screens-send--several-networks-wrong-address': [
    { name: 'refused', steps: [CONTINUE] },
  ],
  'app-screens-home-screens-send--several-networks-invoice': [
    { name: 'review', steps: [CONTINUE] },
  ],
  'app-screens-home-screens-receive--several-networks': [
    { name: 'pick', steps: [{ tapText: 'Ethereum' }, { waitFor: 'Receive on' }] },
  ],
  'app-screens-home-screens-receive--address': [
    { name: 'copied-toast', steps: [{ press: 'label="Copy"', settle: true }] },
  ],
}
