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
  // The confirmation belongs to the sheet's Lightning section, its state and copy: a tap opens it.
  'app-screens-home-screens-overview--asset-sheet-channel-active': [
    {
      name: 'close-channel-confirm',
      steps: [{ tapText: 'Close channel' }, { waitFor: 'Close this channel?' }],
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
