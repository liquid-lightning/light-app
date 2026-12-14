import { hasKind } from '../../../../../shared/guards'

export const IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND = 'liquid.getIdentityPublicKey'

export type IdentityPublicKeyConfirmationData = {
  identity: string
  index: number
  kind: typeof IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND
  network: string
}

export function isIdentityPublicKeyConfirmationData(
  data: unknown,
): data is IdentityPublicKeyConfirmationData {
  return hasKind(data, IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND)
}
