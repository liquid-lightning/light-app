import type { LightningAssetIds, LightningWalletTransfer } from './chainAdapter'
import type { ScopeContext } from './chainLightning'
import type {
  LightningNode,
  NodeFunds,
  NodeMoveInput,
  NodeOnchainFees,
  NodeSendInput,
  OnChainMoveResult,
} from './contract'
import { isLightningError, LightningError } from './errors'
import { MSAT_PER_BASE_UNIT, readMsat } from './msat'

/** The least fee balance an issued-asset channel opens with (light-app `SheetHost.kt:1381`). */
export const ASSET_CHANNEL_MIN_FEE_BALANCE = '3000000'

/** Makes a move's money call: what the caller keeps about the move is kept before it. */
export type HandOver = <R>(call: () => Promise<R>) => Promise<R>

/** A provider failure after which a call may or may not have taken effect. */
export function isProviderOutcomeUnknown(error: unknown): boolean {
  return isLightningError(error, 'transport') || isLightningError(error, 'unavailable')
}

/** `amount` in the chain's base units, above zero: what on-chain sends and channels take. */
export function baseUnitsOf(context: ScopeContext, amount: string): string {
  readMsat(amount, 'Amount')

  const units = context.toBaseUnits(amount)

  if (units === '0') throw new LightningError('invalid-request', 'The amount must be above zero.')

  return units
}

/** A move's transfer from the wallet: base units, or the wallet's send-all (native asset). */
export function walletTransferOf(
  context: ScopeContext,
  { amount, assetId }: NodeMoveInput,
): Pick<LightningWalletTransfer, 'amount' | 'assetId' | 'sendAll'> {
  if (typeof amount === 'string') return { amount: baseUnitsOf(context, amount), assetId }

  if (assetId !== context.assetIds().native) {
    throw new LightningError('invalid-request', 'Sending all applies to the native asset only.')
  }

  // The wallet's send-all takes no amount.
  return { amount: '0', assetId, sendAll: true }
}

/** A fresh node address receiving `assetId`. */
export function nodeAddressFor(
  node: LightningNode,
  ids: LightningAssetIds,
  assetId: string,
): Promise<string> {
  return assetId === ids.native ? node.newAddress() : node.newAssetAddress()
}

const sum = (outputs: NodeFunds['outputs']): bigint =>
  outputs.reduce((total, output) => total + BigInt(output.amount), 0n)

/** The node's on-chain outputs of an asset that no transaction spends yet. */
function unspentOutputs(funds: NodeFunds, providerAssetId: string): NodeFunds['outputs'] {
  return funds.outputs.filter(
    output => output.providerAssetId === providerAssetId && !output.reserved,
  )
}

/** The node's on-chain funds of the asset: all of it, and what can be spent now. */
export function onNodeOf(
  funds: NodeFunds,
  providerAssetId: string,
): { all: bigint; confirmed: bigint } {
  const outputs = unspentOutputs(funds, providerAssetId)

  return { all: sum(outputs), confirmed: sum(outputs.filter(output => output.confirmed)) }
}

/** The node's native money, as moving it has to count it. Msat. */
export type NativeOnNode = {
  /** On chain on the node, not being spent, confirmed or not. */
  all: bigint
  confirmed: bigint
  /** What the node must keep once it has a channel. */
  reserve: bigint
  /**
   * The part of `reserve` a send must leave now: all of it while the node lists a channel, a
   * closed one included (the node keeps it listed, and the reserve held, for 100 blocks more).
   */
  held: bigint
  /** Null when the node has no fee rate. */
  fees: NodeOnchainFees | null
}

/** What a native send of `amount` costs, by how many of the node's outputs it takes. */
function sendFeeOf(funds: NodeFunds, providerNative: string, fees: NodeOnchainFees | null): bigint {
  if (!fees) return 0n

  const inputs = Math.max(1, unspentOutputs(funds, providerNative).length)

  return BigInt(fees.send) + BigInt(fees.perInput) * BigInt(inputs - 1)
}

export type NodeMoney = {
  funds: NodeFunds
  native: NativeOnNode
  /** The fee of a native send from the node, taking every output it has at worst. */
  sendFee: bigint
  /** What the owner can send of the native asset, the reserve and the fee aside. */
  nativeFree: bigint
  /** The asset's money on the node no operation is about to move. */
  uncommitted: (providerAssetId: string) => bigint
}

const atLeastZero = (value: bigint) => (value > 0n ? value : 0n)

/**
 * Reads the node's on-chain money with what bounds its moves. `committedOf`: per provider asset,
 * what running operations are about to move, which is nobody else's to plan with.
 */
export async function readNodeMoney(
  node: LightningNode,
  ids: LightningAssetIds,
  committedOf: (funds: NodeFunds) => ReadonlyMap<string, bigint> = () => new Map(),
): Promise<NodeMoney> {
  const [funds, channels, reserve, fees] = await Promise.all([
    node.funds(),
    node.channels(),
    node.emergencyReserve(),
    node.onchainFees(),
  ])
  const providerNative = ids.providerNative.id
  const { all, confirmed } = onNodeOf(funds, providerNative)
  const committed = committedOf(funds)
  const uncommitted = (providerAssetId: string) =>
    atLeastZero(onNodeOf(funds, providerAssetId).all - (committed.get(providerAssetId) ?? 0n))
  const kept = BigInt(reserve ?? '0')
  const held = channels.length > 0 ? kept : 0n
  const sendFee = sendFeeOf(funds, providerNative, fees)

  return {
    funds,
    native: { all, confirmed, fees, held, reserve: kept },
    nativeFree: wholeUnits(atLeastZero(uncommitted(providerNative) - held - sendFee)),
    sendFee,
    uncommitted,
  }
}

/** `msat` without its fraction of a base unit, which no on-chain move takes. */
export function wholeUnits(msat: bigint): bigint {
  return msat - (msat % MSAT_PER_BASE_UNIT)
}

/** Sends the node's on-chain funds of `assetId` to `address`. */
export async function sendFromNode(
  node: LightningNode,
  context: ScopeContext,
  { address, amount, assetId, feeRate }: Omit<NodeSendInput, 'idempotencyKey'>,
  handOver: HandOver,
): Promise<OnChainMoveResult> {
  const ids = context.assetIds()

  if (assetId === ids.native) {
    if (typeof amount === 'string') baseUnitsOf(context, amount)

    return handOver(() => node.withdraw({ address, amount, feeRate }))
  }

  if (feeRate !== undefined) {
    throw new LightningError('invalid-request', 'A fee rate applies to the native asset only.')
  }

  const providerAssetId = ids.toProvider(assetId)
  const funds = await node.funds()

  if (BigInt(funds.feeBalance) <= 0n) {
    throw new LightningError('invalid-state', 'Sending an asset needs a fee balance.')
  }

  const sent =
    typeof amount === 'string' ? amount : onNodeOf(funds, providerAssetId).confirmed.toString()

  baseUnitsOf(context, sent)

  return handOver(() => node.sendAsset({ address, amount: sent, providerAssetId }))
}
