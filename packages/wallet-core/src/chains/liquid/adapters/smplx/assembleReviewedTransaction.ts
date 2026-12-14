import type { SmplxTransactionBuilder } from '@repo/liquid-native'
import {
  type ManifestReview,
  Refusal,
  type TransactionDraft,
  type TypedWitness,
} from '@repo/tx-manifest'

import type { LiquidNative } from '../../../../ports'
import { smplxFailure } from './compileProgramWithSmplx'

export type AssemblingBuilder = Pick<
  SmplxTransactionBuilder,
  | 'addInput'
  | 'addIssuanceInput'
  | 'addOutput'
  | 'addProgramInput'
  | 'addProgramIssuanceInput'
  | 'addProgramReissuanceInput'
  | 'addReissuanceInput'
  | 'setInputSequence'
  | 'setLocktimeHeight'
  | 'setUnusedWitnesses'
  | 'uniffiDestroy'
>

export async function assembleReviewedTransaction<Builder extends AssemblingBuilder, Finished>(
  draft: TransactionDraft,
  input: {
    blindingPublicKeyHex: string
    signingDerivationPath: string
    smplx: Pick<LiquidNative, 'SmplxError'> & { SmplxTransactionBuilder: new () => Builder }
  },
  finish: (builder: Builder) => Promise<Finished>,
): Promise<Finished> {
  if (draft.inputOrder.length === 0) {
    throw new Refusal(`Nothing funds "${draft.action}".`, 'shortfall')
  }

  if (draft.outputs.length === 0) {
    throw new Refusal(`"${draft.action}" pays nothing, so there is nothing to build.`)
  }

  const issuing = new Map<string, TransactionDraft['issuances'][number]>()

  for (const issuance of draft.issuances) {
    const key = outpointKey(issuance.outpoint)

    if (issuing.has(key)) {
      throw new Refusal(
        `Input ${issuance.inputId} issues an asset from ${issuance.outpoint.txid}:` +
          `${issuance.outpoint.vout}, which another input of this transaction already ` +
          'issues from. One output cannot create two assets.',
      )
    }

    issuing.set(key, issuance)
  }

  const spending = new Set(
    draft.inputOrder.map(planned =>
      outpointKey(planned.source === 'program' ? planned.program : planned.utxo),
    ),
  )
  const stranded = draft.issuances.find(issuance => !spending.has(outpointKey(issuance.outpoint)))

  if (stranded) {
    throw new Refusal(
      `Input ${stranded.inputId} issues an asset from an output this transaction does not ` +
        'spend, so the asset would never exist.',
    )
  }

  if (spending.size !== draft.inputOrder.length) {
    throw new Refusal(`"${draft.action}" spends one of its outputs more than once.`)
  }

  const builder = new input.smplx.SmplxTransactionBuilder()

  try {
    if (draft.locktimeHeight !== undefined) {
      builder.setLocktimeHeight(draft.locktimeHeight)
    }

    const placed = new Set<string>()

    for (const [index, planned] of draft.inputOrder.entries()) {
      const key =
        planned.source === 'program' ? outpointKey(planned.program) : outpointKey(planned.utxo)
      const issuance = issuing.get(key)

      if (issuance) {
        placed.add(key)
      }

      if (planned.source === 'program') {
        const { program } = planned
        const witness = witnessValuesJson(program.witnessValues)

        if (issuance?.kind === 'reissue') {
          builder.addProgramReissuanceInput(
            program.txid,
            program.vout,
            program.txOutHex,
            program.source,
            program.argumentsJson,
            witness,
            program.signatureWitness,
            issuance.assetAmountSats,
            simplexEntropy(issuance.entropy),
            program.blindingSecretsJson ?? '',
            program.extraLeavesJson,
            program.includeDebugSymbols,
            input.signingDerivationPath,
          )
        } else if (issuance) {
          builder.addProgramIssuanceInput(
            program.txid,
            program.vout,
            program.txOutHex,
            program.source,
            program.argumentsJson,
            witness,
            program.signatureWitness,
            issuance.assetAmountSats,
            issuance.inflationAmountSats,
            undefined,
            program.blindingSecretsJson,
            program.extraLeavesJson,
            program.includeDebugSymbols,
            input.signingDerivationPath,
          )
        } else {
          builder.addProgramInput(
            program.txid,
            program.vout,
            program.txOutHex,
            program.source,
            program.argumentsJson,
            witness,
            program.signatureWitness,
            program.blindingSecretsJson,
            program.extraLeavesJson,
            program.includeDebugSymbols,
            input.signingDerivationPath,
          )
        }

        if (program.unusedWitnesses) {
          // Sequential: each input is complete before the next is added, as the plan orders them.
          await builder.setUnusedWitnesses(index, program.unusedWitnesses)
        }

        continue
      }

      const { utxo } = planned
      refuseUnsignable(utxo)

      if (!issuance) {
        builder.addInput(
          utxo.txid,
          utxo.vout,
          utxo.txOut,
          utxo.blindingSecretsJson,
          utxo.derivationPath,
        )

        continue
      }

      if (issuance.kind === 'reissue') {
        builder.addReissuanceInput(
          utxo.txid,
          utxo.vout,
          utxo.txOut,
          issuance.assetAmountSats,
          simplexEntropy(issuance.entropy),
          utxo.blindingSecretsJson ?? '',
          utxo.derivationPath,
        )
      } else {
        builder.addIssuanceInput(
          utxo.txid,
          utxo.vout,
          utxo.txOut,
          issuance.assetAmountSats,
          issuance.inflationAmountSats,
          undefined,
          utxo.blindingSecretsJson,
          utxo.derivationPath,
        )
      }
    }

    for (const [index, { sequence }] of draft.inputOrder.entries()) {
      if (sequence !== undefined) {
        builder.setInputSequence(index, sequence)
      }
    }

    const missed = draft.issuances.find(issuance => !placed.has(outpointKey(issuance.outpoint)))

    if (missed) {
      throw new Refusal(
        `Input ${missed.inputId} issues an asset from an output this transaction does not ` +
          'spend, so the asset would never exist.',
      )
    }

    for (const output of draft.outputs) {
      builder.addOutput(
        output.scriptPubKeyHex,
        output.sats,
        output.asset,
        output.blinded ? (output.blindingPublicKeyHex ?? input.blindingPublicKeyHex) : undefined,
        output.assetBlindingFactor,
        output.valueBlindingFactor,
      )
    }

    return await finish(builder)
  } catch (error) {
    if (error instanceof Refusal) {
      throw error
    }

    throw new Refusal(
      `This transaction could not be assembled: ${String(smplxFailure(input.smplx, error))}`,
      'built-something-else',
    )
  } finally {
    builder.uniffiDestroy()
  }
}

function refuseUnsignable(utxo: ManifestReview['selected'][number]): void {
  const at = `${utxo.txid}:${utxo.vout}`

  if (!utxo.confidential) {
    return
  }

  if (utxo.blindingSecretsJson === undefined) {
    throw new Refusal(
      `This wallet holds ${at} blinded but did not say what it unblinds to, so it cannot be spent.`,
      'built-something-else',
    )
  }

  if (utxo.derivationPath === undefined) {
    throw new Refusal(
      `This wallet did not say which key spends ${at}, so it cannot be signed.`,
      'built-something-else',
    )
  }
}

function witnessValuesJson(values: TypedWitness[] | undefined): string | undefined {
  if (!values || values.length === 0) {
    return undefined
  }

  return JSON.stringify(
    Object.fromEntries(values.map(({ name, type, value }) => [name, { type, value }])),
  )
}

function simplexEntropy(entropy: string): string {
  return (entropy.match(/../g) ?? []).reverse().join('')
}

function outpointKey(outpoint: { txid: string; vout: number }): string {
  return `${outpoint.txid.trim().toLowerCase()}:${outpoint.vout}`
}
