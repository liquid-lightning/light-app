import type { AssetId } from '../../wallet/types'
import type { LightningAssetIds } from '../chainAdapter'
import type { LightningOperationStep, Msat } from '../contract'
import { nativeForIssued, type NodeMoney, wholeUnits } from '../nodeFunds'

/** A step before it runs. */
export type PlannedStep = Pick<LightningOperationStep, 'kind' | 'assetId' | 'amount' | 'fee'>

/** What the node's native funds are topped up to for fees: one channel's need and a few sends. */
const NATIVE_TARGET = 5_000_000n
/** The least worth a wallet transaction; a smaller shortfall is rounded up to it. */
const MIN_WALLET_SEND = 1_000_000n

const max = (a: bigint, b: bigint) => (a > b ? a : b)
const min = (a: bigint, b: bigint) => (a < b ? a : b)
const msat = (value: bigint): Msat => value.toString()

/** The native funds the wallet has to add for the node to hold `needed`; null when it does. */
function planNativeTopUp({ nativeForFees: balance }: NodeMoney, needed: bigint): Msat | null {
  if (balance >= needed) return null

  const short = max(NATIVE_TARGET, needed) - balance

  return msat(max(MIN_WALLET_SEND, wholeUnits(short + 999n)))
}

/** Wallet steps carry no fee here: the wallet quotes them. */
const topUpStep = (assetId: AssetId, amount: Msat): PlannedStep => ({
  amount,
  assetId,
  fee: null,
  kind: 'top-up',
})

/**
 * Opening a channel of `amount`: the node's own free money first, the rest from the wallet. A
 * native opening also needs the reserve and its fee on the node, so an empty node takes them from
 * the wallet too. An issued asset's opening pays its fees from the node's native funds; when those
 * are short they come from the wallet first, so a failed top-up never leaves the asset behind.
 */
export function planOpenChannel(
  ids: LightningAssetIds,
  money: NodeMoney,
  { amount, assetId }: { amount: Msat; assetId: AssetId },
): {
  nativeTopUp: Msat | null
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
    kind: 'open',
  })
  const topUp = (fromWallet: bigint): PlannedStep[] =>
    fromWallet > 0n ? [topUpStep(assetId, msat(fromWallet))] : []

  if (assetId === ids.native) {
    const { reserve } = money.native
    const all = money.uncommitted(ids.providerNative.id)
    // The opening may take the node's own output and the top-up's: two inputs.
    const fee = fees ? BigInt(fees.open) + BigInt(fees.perInput) : 0n
    const free = wholeUnits(max(0n, all - reserve - fee))
    const short = wanted + reserve + fee - all
    const fromWallet = short > 0n ? max(MIN_WALLET_SEND, wholeUnits(short + 999n)) : 0n

    return {
      nativeTopUp: null,
      free,
      fromNode: min(free, wanted),
      fromWallet,
      reserve: min(fromWallet, max(0n, reserve - all)),
      steps: [...topUp(fromWallet), open(fees?.open ?? null)],
    }
  }

  const providerAssetId = ids.toProvider(assetId)
  const free = money.uncommitted(providerAssetId)
  const fromNode = min(free, wanted)
  const fromWallet = wanted - fromNode
  const fee = money.issuedFee('open', providerAssetId, wanted)
  const nativeTopUp = planNativeTopUp(money, nativeForIssued('open', fee))

  return {
    nativeTopUp,
    free,
    fromNode,
    fromWallet,
    reserve: 0n,
    steps: [
      ...(nativeTopUp ? [topUpStep(ids.native, nativeTopUp)] : []),
      ...topUp(fromWallet),
      open(fee),
    ],
  }
}

/**
 * Moving `amount` (null: what the step before brings) from the node to the wallet, and the
 * native funds the node lacks for an issued asset's fee; null when it has enough.
 */
export function planWithdraw(
  ids: LightningAssetIds,
  money: NodeMoney,
  { amount, assetId }: { amount: Msat | null; assetId: AssetId },
): { fee: Msat | null; nativeTopUp: Msat | null; steps: PlannedStep[] } {
  const withdraw = (fee: Msat | null): PlannedStep => ({ amount, assetId, fee, kind: 'withdraw' })

  if (assetId === ids.native) {
    const fee = money.native.fees ? msat(money.sendFee) : null

    return { fee, nativeTopUp: null, steps: [withdraw(fee)] }
  }

  const fee = money.issuedFee(
    'withdraw',
    ids.toProvider(assetId),
    amount === null ? null : BigInt(amount),
  )
  const nativeTopUp = planNativeTopUp(money, nativeForIssued('withdraw', fee))

  return {
    fee,
    nativeTopUp,
    steps: [...(nativeTopUp ? [topUpStep(ids.native, nativeTopUp)] : []), withdraw(fee)],
  }
}
