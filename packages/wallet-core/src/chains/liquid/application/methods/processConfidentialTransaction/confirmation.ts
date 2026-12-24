import { BLINDING_WORDS, type ShownConfirmation } from '@repo/tx-manifest'

import type { ConfirmationAccount } from '../../../../../accounts/accountGroups'
import { isRecord } from '../../../../../shared/guards'
import { FEE_SPEEDS, type SpeedRate } from '../../../../../wallet/feeSpeeds'
import type { KnownAsset } from '../../confirmationFacts'

export const PROCESS_CT_CONFIRMATION_KIND = 'liquid.processConfidentialTransaction'

/** Each reviewed action names its account; the id is the wallet's own. */
export type ProcessCtConfirmationData = Pick<ConfirmationAccount, 'accountGroupId'> & {
  assets: Record<string, KnownAsset>
  broadcast: boolean
  kind: typeof PROCESS_CT_CONFIRMATION_KIND
  network: string
  /** The action reviewed at each fee speed; the person's choice is a `FeeSpeedChoice`. */
  speeds: (SpeedRate & { shown: ShownConfirmation })[]
}

const ROW_KINDS = new Set(['address', 'change', 'data', 'program', 'taproot', 'wallet'])

const ORIGINS = new Set(['computed', 'dapp', 'verified'])

const BLINDING = new Set<string>(BLINDING_WORDS)

const UNSIGNED = /^\d+$/
const SIGNED = /^-?\d+$/

function provenanced(value: unknown, carries: (held: unknown) => boolean): boolean {
  return isRecord(value) && ORIGINS.has(value.origin as string) && carries(value.value)
}

const provenancedString = (value: unknown): boolean =>
  provenanced(value, held => typeof held === 'string')
const provenancedBlindingWord = (value: unknown): boolean =>
  provenanced(value, held => typeof held === 'string' && BLINDING.has(held))
const provenancedBoolean = (value: unknown): boolean =>
  provenanced(value, held => typeof held === 'boolean')
const provenancedAmount = (value: unknown, pattern: RegExp): boolean =>
  provenanced(value, held => typeof held === 'string' && pattern.test(held))

function everyRow(value: unknown, row: (entry: unknown) => boolean): boolean {
  return Array.isArray(value) && value.every(entry => row(entry))
}

export function isProcessCtConfirmationData(value: unknown): value is ProcessCtConfirmationData {
  if (!isRecord(value) || value.kind !== PROCESS_CT_CONFIRMATION_KIND) {
    return false
  }

  if (
    typeof value.broadcast !== 'boolean' ||
    typeof value.network !== 'string' ||
    !isRecord(value.assets) ||
    !Object.values(value.assets).every(
      known =>
        isRecord(known) && typeof known.ticker === 'string' && typeof known.decimals === 'number',
    )
  ) {
    return false
  }

  return (
    Array.isArray(value.speeds) &&
    value.speeds.length > 0 &&
    value.speeds.every(
      speed =>
        isRecord(speed) &&
        (FEE_SPEEDS as readonly unknown[]).includes(speed.speed) &&
        typeof speed.feeRateSatPerKvb === 'number' &&
        typeof speed.targetBlocks === 'number' &&
        isShown(speed.shown),
    )
  )
}

function isShown(shown: unknown): boolean {
  return (
    isRecord(shown) &&
    provenancedString(shown.account) &&
    provenancedString(shown.action) &&
    provenancedString(shown.protocol) &&
    provenancedString(shown.feeAsset) &&
    provenancedAmount(shown.feeSats, UNSIGNED) &&
    everyRow(
      shown.netEffect,
      row => isRecord(row) && provenancedString(row.asset) && provenancedAmount(row.sats, SIGNED),
    ) &&
    everyRow(shown.inputs, isFlowRow) &&
    everyRow(
      shown.issuances,
      row =>
        isRecord(row) &&
        typeof row.index === 'number' &&
        (row.kind === 'new' || row.kind === 'reissue') &&
        provenancedString(row.asset) &&
        provenancedString(row.token) &&
        provenancedAmount(row.sats, UNSIGNED) &&
        provenancedAmount(row.tokenSats, UNSIGNED),
    ) &&
    everyRow(shown.outputs, isFlowRow) &&
    everyRow(
      shown.programs,
      row =>
        isRecord(row) &&
        provenancedString(row.address) &&
        provenancedString(row.cmr) &&
        provenancedString(row.tapleafHash) &&
        provenancedString(row.utxoType) &&
        provenancedBoolean(row.verified),
    ) &&
    everyRow(
      shown.blindedAmounts,
      row => isRecord(row) && provenancedString(row.id) && provenancedBlindingWord(row.decidedBy),
    ) &&
    everyRow(
      shown.publishedAmounts,
      row => isRecord(row) && provenancedString(row.id) && provenancedBlindingWord(row.reason),
    ) &&
    (shown.summary === undefined || provenanced(shown.summary, isIntent))
  )
}

function isIntent(parts: unknown): boolean {
  return everyRow(
    parts,
    part =>
      isRecord(part) &&
      (typeof part.text === 'string' ||
        (typeof part.asset === 'string' && /^[0-9a-f]{64}$/.test(part.asset))),
  )
}

function isFlowRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    ROW_KINDS.has(row.kind as string) &&
    provenancedString(row.asset) &&
    provenancedAmount(row.sats, UNSIGNED) &&
    (row.label === undefined || provenancedString(row.label)) &&
    (row.name === undefined || provenancedString(row.name)) &&
    (row.address === undefined || provenancedString(row.address)) &&
    (row.outputKey === undefined || provenancedString(row.outputKey)) &&
    (row.dataBytes === undefined || typeof row.dataBytes === 'number')
  )
}
