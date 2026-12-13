import type { LiquidSignPsetReview } from '../../../domain/pset/types'
import type { KnownAsset } from '../../confirmationFacts'

export const SIGN_PSET_CONFIRMATION_KIND = 'liquid.signPset'

export type SignPsetConfirmationData = {
  account: string
  assets: Record<string, KnownAsset>
  broadcast: boolean
  kind: typeof SIGN_PSET_CONFIRMATION_KIND
  network: string
  policyAssetId: string
  signInputs: number[]
  transaction: Omit<LiquidSignPsetReview, 'pset'>
}
