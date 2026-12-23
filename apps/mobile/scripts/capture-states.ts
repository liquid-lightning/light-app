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

const showRecoveryPhrase: CaptureStep = { press: 'label="Show recovery phrase"', settle: true }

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
  ],
  // The header's menus are native on iOS: nothing but a tap opens them.
  'app-screens-home-screens-overview--default': [
    { name: 'account-menu', steps: [{ press: 'label="Account"', settle: true }] },
    { name: 'network-menu', steps: [{ press: 'label="Network"', settle: true }] },
    // The asset above the gauge opens the list of every asset.
    {
      name: 'asset-search',
      steps: [{ tapText: 'Liquid Bitcoin' }, { waitFor: 'Assets' }],
    },
  ],
  // Each fact chip explains itself in a popover; the copy button beside the name copies the ID.
  'app-screens-home-screens-asset--default': [
    {
      name: 'listed-popover',
      steps: [{ press: 'label="Listed, more info"', settle: true }],
    },
    {
      name: 'network-popover',
      steps: [{ press: 'label="Liquid Testnet, more info"', settle: true }],
    },
    { name: 'copied-toast', steps: [{ press: 'label="Copy asset ID"', settle: true }] },
  ],
  // An unlisted asset's chip shows the full ID to check against whoever sent it.
  'app-screens-home-screens-asset--unlisted-asset': [
    {
      name: 'unlisted-popover',
      steps: [{ press: 'label="Unlisted, more info"', settle: true }],
    },
  ],
  // A listed issued asset names its issuer's domain.
  'app-screens-home-screens-asset--issued-listed-asset': [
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
      name: 'close-confirm',
      steps: [{ tapText: 'Close channel' }, { waitFor: 'Close Channel 1?' }],
    },
  ],
  'app-screens-home-screens-lightning-move--to-wallet': [
    { name: 'max', steps: [{ press: 'label="Max"', settle: true }] },
    { name: 'too-much', steps: [{ fill: 'label="Amount (L-BTC)"', text: '0.5' }] },
  ],
  // More than the channels have room for: how much they have, and what makes more.
  'app-screens-home-screens-receive--lightning-invoice': [
    { name: 'over-room', steps: [{ fill: 'label="Amount (L-BTC)" editable=true', text: '0.01' }] },
  ],
  // A held transaction releases only after its confirmation.
  'app-screens-home-screens-transaction--held-signed-not-sent': [
    {
      name: 'release-confirm',
      steps: [{ tapText: 'Release coins' }, { waitFor: 'Release the coins?' }],
    },
  ],
  // The QR scanner is left out: opening it raises the system camera prompt, which stays
  // over every later capture.
  'app-screens-home-screens-send--default': [
    { name: 'asset-picker', steps: [{ press: 'role=cell label="Asset"', settle: true }] },
  ],
  'app-screens-home-screens-receive--confidential': [
    {
      name: 'address-info',
      steps: [{ press: 'label="What confidential address is for"', settle: true }],
    },
    { name: 'copied-toast', steps: [{ press: 'Copy address', settle: true }] },
  ],
}
