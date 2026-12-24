import type { ConfirmationAccount } from '../../../../../accounts/accountGroups'
import { hasKind } from '../../../../../shared/guards'
import type { LiquidSignPsetReview } from '../../../domain/pset/types'
import type { KnownAsset } from '../../confirmationFacts'

export const SIGN_PSET_CONFIRMATION_KIND = 'liquid.signPset'

export type SignPsetConfirmationData = ConfirmationAccount & {
  assets: Record<string, KnownAsset>
  broadcast: boolean
  kind: typeof SIGN_PSET_CONFIRMATION_KIND
  network: string
  policyAssetId: string
  signInputs: number[]
  transaction: Omit<LiquidSignPsetReview, 'pset'>
}

export function isSignPsetConfirmationData(data: unknown): data is SignPsetConfirmationData {
  if (!hasKind(data, SIGN_PSET_CONFIRMATION_KIND)) return false

  const candidate = data as Partial<SignPsetConfirmationData>

  return (
    typeof candidate.account === 'string' &&
    typeof candidate.broadcast === 'boolean' &&
    typeof candidate.network === 'string' &&
    typeof candidate.policyAssetId === 'string' &&
    typeof candidate.assets === 'object' &&
    Array.isArray(candidate.signInputs) &&
    Array.isArray(candidate.transaction?.inputs) &&
    Array.isArray(candidate.transaction.outputs) &&
    Array.isArray(candidate.transaction.netEffect) &&
    Array.isArray(candidate.transaction.fees)
  )
}
