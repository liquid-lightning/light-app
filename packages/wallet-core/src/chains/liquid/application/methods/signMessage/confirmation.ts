import { hasKind } from '../../../../../shared/guards'

export const SIGN_MESSAGE_CONFIRMATION_KIND = 'liquid.signMessage'

export type SignMessageConfirmationData = {
  address: string
  kind: typeof SIGN_MESSAGE_CONFIRMATION_KIND
  message: string
  network: string
  protocol: string
}

export function isSignMessageConfirmationData(data: unknown): data is SignMessageConfirmationData {
  return hasKind(data, SIGN_MESSAGE_CONFIRMATION_KIND)
}
