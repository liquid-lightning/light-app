export const IDENTITY_SHARED_KEY_CONFIRMATION_KIND = 'liquid.getIdentitySharedKey'

export type IdentitySharedKeyConfirmationData = {
  identity: string
  index: number
  kdfInfo: string
  kdfInfoFingerprint: string
  kdfInfoText?: string
  kdfSalt: string
  kind: typeof IDENTITY_SHARED_KEY_CONFIRMATION_KIND
  network: string
  theirPublicKey: string
  theirPublicKeyFingerprint: string
}
