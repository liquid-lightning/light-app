import type { AssetId } from '../../wallet/types'
import type { LightningAssetIds } from '../chainAdapter'
import type { FeeBalanceSource, LightningOperationStep, Msat } from '../contract'
import { ASSET_CHANNEL_MIN_FEE_BALANCE, type NodeMoney, wholeUnits } from '../nodeFunds'

/** A step before it runs. */
export type PlannedStep = Pick<
  LightningOperationStep,
  'kind' | 'assetId' | 'amount' | 'fee' | 'from'
>

/** What a short fee balance is topped up to: one channel's need and a few sends. */
const FEE_BALANCE_TARGET = 5_000_000n
/** The least worth a wallet transaction; a smaller shortfall is rounded up to it. */
const MIN_WALLET_SEND = 1_000_000n

const max = (a: bigint, b: bigint) => (a > b ? a : b)
const min = (a: bigint, b: bigint) => (a < b ? a : b)
const msat = (value: bigint): Msat => value.toString()

/** The fee-balance top-up a move of an issued asset needs first; null when it holds enough. */
export function planFeeBalance(
  { funds, nativeFree }: NodeMoney,
  needed: bigint,
): FeeBalanceSource | null {
  const balance = BigInt(funds.feeBalance)

  if (balance >= needed) return null

  const amount = FEE_BALANCE_TARGET - balance

  return { amount: msat(amount), from: nativeFree >= amount ? 'node' : 'wallet' }
}

const feeBalanceStep = (
  ids: LightningAssetIds,
  money: NodeMoney,
  { amount, from }: FeeBalanceSource,
): PlannedStep => ({
  amount,
  assetId: ids.native,
  fee: from === 'node' && money.native.fees ? msat(money.sendFee) : null,
  from,
  kind: 'fee-balance',
})

/**
 * Opening a channel of `amount`: the node's own free money first, the rest from the wallet. A
 * native opening also needs the reserve and its fee on the node, so an empty node takes them from
 * the wallet too. An issued asset's opening pays from the fee balance, topped up when short.
 * Wallet steps carry no fee here: the wallet quotes them.
 */
export function planOpenChannel(
  ids: LightningAssetIds,
  money: NodeMoney,
  { amount, assetId }: { amount: Msat; assetId: AssetId },
): {
  feeBalance: FeeBalanceSource | null
  free: bigint
  fromNode: bigint
  fromWallet: bigint
  reserve: bigint
  steps: PlannedStep[]
} {
  const wanted = BigInt(amount)
  const { fees } = money.native
  const open = (fee: Msat | null): PlannedStep => ({
    amount,
    assetId,
    fee,
    from: null,
    kind: 'open',
  })
  const topUp = (fromWallet: bigint): PlannedStep[] =>
    fromWallet > 0n
      ? [{ amount: msat(fromWallet), assetId, fee: null, from: null, kind: 'top-up' }]
      : []

  if (assetId === ids.native) {
    const { reserve } = money.native
    const all = money.uncommitted(ids.providerNative.id)
    // The opening may take the node's own output and the top-up's: two inputs.
    const fee = fees ? BigInt(fees.open) + BigInt(fees.perInput) : 0n
    const free = wholeUnits(max(0n, all - reserve - fee))
    const short = wanted + reserve + fee - all
    const fromWallet = short > 0n ? max(MIN_WALLET_SEND, wholeUnits(short + 999n)) : 0n

    return {
      feeBalance: null,
      free,
      fromNode: min(free, wanted),
      fromWallet,
      reserve: min(fromWallet, max(0n, reserve - all)),
      steps: [...topUp(fromWallet), open(fees?.open ?? null)],
    }
  }

  const free = money.uncommitted(ids.toProvider(assetId))
  const fromNode = min(free, wanted)
  const fromWallet = wanted - fromNode
  const feeBalance = planFeeBalance(money, BigInt(ASSET_CHANNEL_MIN_FEE_BALANCE))

  return {
    feeBalance,
    free,
    fromNode,
    fromWallet,
    reserve: 0n,
    steps: [
      ...topUp(fromWallet),
      ...(feeBalance ? [feeBalanceStep(ids, money, feeBalance)] : []),
      open(fees?.openIssued ?? null),
    ],
  }
}

/** The fee-balance top-up a send of `assetId` from the node needs; null for the native asset. */
export function planSendFeeBalance(
  ids: LightningAssetIds,
  money: NodeMoney,
  assetId: AssetId,
): FeeBalanceSource | null {
  if (assetId === ids.native) return null

  // Without a rate, any fee balance may do: the node decides.
  return planFeeBalance(money, BigInt(money.native.fees?.sendIssued ?? '1'))
}

/** Moving `amount` (null: what the step before brings) from the node to the wallet. */
export function planWithdraw(
  ids: LightningAssetIds,
  money: NodeMoney,
  { amount, assetId }: { amount: Msat | null; assetId: AssetId },
): PlannedStep[] {
  const { fees } = money.native
  const feeBalance = planSendFeeBalance(ids, money, assetId)
  const fee = assetId === ids.native ? msat(money.sendFee) : fees?.sendIssued

  return [
    ...(feeBalance ? [feeBalanceStep(ids, money, feeBalance)] : []),
    { amount, assetId, fee: fees && fee ? fee : null, from: null, kind: 'withdraw' },
  ]
}
