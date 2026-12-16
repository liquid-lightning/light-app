import { hasKind } from '../../../../../shared/guards'

export const SIGN_IDENTITY_CONFIRMATION_KIND = 'liquid.signIdentity'

export type SignIdentityConfirmationData = {
  challenge: string
  fingerprint: string
  identity: string
  index: number
  kind: typeof SIGN_IDENTITY_CONFIRMATION_KIND
  network: string
  text?: string
}

export function isSignIdentityConfirmationData(
  data: unknown,
): data is SignIdentityConfirmationData {
  return hasKind(data, SIGN_IDENTITY_CONFIRMATION_KIND)
}
