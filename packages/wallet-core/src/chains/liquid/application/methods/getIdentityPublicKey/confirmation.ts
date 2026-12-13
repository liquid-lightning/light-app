export const IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND = 'liquid.getIdentityPublicKey'

export type IdentityPublicKeyConfirmationData = {
  identity: string
  index: number
  kind: typeof IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND
  network: string
}
