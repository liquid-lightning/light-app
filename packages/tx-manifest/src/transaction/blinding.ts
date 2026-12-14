export type Blinding = 'blinded' | 'open'

/** Why an output is blinded or left open: a closed set the app words for the person. */
export const BLINDING_WORDS = [
  'beside-lone-output',
  'chain',
  'confidential-input',
  'lone-output',
  'output',
  'spendable-change',
  'unblindable',
] as const

export type BlindingWord = (typeof BLINDING_WORDS)[number]

export type BlindingDecision = {
  blinding: Blinding
  decidedBy: BlindingWord
}

export type UnblindableTarget = 'program' | 'data'

export function resolveBlinding(input: {
  change?: boolean
  declared?: unknown
  unblindable?: UnblindableTarget
}): BlindingDecision {
  if (input.unblindable) {
    return { blinding: 'open', decidedBy: 'unblindable' }
  }

  if (input.change && typeof input.declared !== 'boolean') {
    return { blinding: 'open', decidedBy: 'spendable-change' }
  }

  return byPrecedence(input)
}

export function resolveChangeBlinding(
  planned: BlindingDecision,
  spendsConfidentialInput: boolean,
): BlindingDecision {
  if (!spendsConfidentialInput || planned.blinding === 'blinded') {
    return planned
  }

  return { blinding: 'blinded', decidedBy: 'confidential-input' }
}

function byPrecedence(input: { declared?: unknown }): BlindingDecision {
  if (typeof input.declared === 'boolean') {
    return { blinding: input.declared ? 'blinded' : 'open', decidedBy: 'output' }
  }

  return { blinding: 'blinded', decidedBy: 'chain' }
}
