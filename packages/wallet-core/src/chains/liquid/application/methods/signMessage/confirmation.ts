export const SIGN_MESSAGE_CONFIRMATION_KIND = 'liquid.signMessage'

export type SignMessageConfirmationData = {
  address: string
  kind: typeof SIGN_MESSAGE_CONFIRMATION_KIND
  message: string
  network: string
  protocol: string
}
