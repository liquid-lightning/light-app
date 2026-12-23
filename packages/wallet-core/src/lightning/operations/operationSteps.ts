import type { ScopeContext } from '../chainLightning'
import type { LightningNode, ProviderChannel } from '../contract'
import { LightningError } from '../errors'
import {
  ASSET_CHANNEL_MIN_FEE_BALANCE,
  isProviderOutcomeUnknown,
  nodeAddressFor,
  onNodeOf,
  readNodeMoney,
  sendFromNode,
  walletTransferOf,
  wholeUnits,
} from '../nodeFunds'
import type { OperationRecord, OperationStepRecord, StepAttempt } from './operationRecords'

/** The running node and the chain's side an operation's step works with. */
export type StepRun = { node: LightningNode; context: ScopeContext }

/** A step's transaction with the network, and the channel it opens. */
export type SentStep = { txid: string | null; channelId?: string }

/** Keeps the attempt before the money call; a rejection means nothing was sent. */
export type KeepAttempt = (attempt: Partial<Omit<StepAttempt, 'at'>>) => Promise<void>

/** Whether the money of the step comes from the account's wallet, which signs it here. */
const isFromWallet = (step: OperationStepRecord) =>
  step.kind === 'top-up' || (step.kind === 'fee-balance' && step.from === 'wallet')

const amountOf = (step: OperationStepRecord): string => {
  if (step.amount === null) throw new LightningError('invalid-state', 'The amount is not known.')

  return step.amount
}

const channelIdOf = ({ channelId }: OperationRecord): string => {
  if (channelId === null) throw new LightningError('invalid-state', 'The operation has no channel.')

  return channelId
}

/** Whether the node can pay for the step now; a wallet send and a close need nothing there. */
export async function hasFunds(
  { context, node }: StepRun,
  step: OperationStepRecord,
): Promise<boolean> {
  if (isFromWallet(step) || step.kind === 'close') return true

  const ids = context.assetIds()
  const { funds, native, sendFee } = await readNodeMoney(node, ids)
  const isOpening = step.kind === 'open'

  if (step.assetId === ids.native) {
    // Everything the node has: only once nothing of it is still confirming.
    if (step.takesAll) return native.confirmed > 0n && native.confirmed === native.all

    const fee = isOpening ? BigInt(native.fees?.open ?? '0') : sendFee
    const kept = isOpening ? native.reserve : native.held

    return native.confirmed >= BigInt(amountOf(step)) + kept + fee
  }

  const { all, confirmed } = onNodeOf(funds, ids.toProvider(step.assetId))
  const feeBalance = BigInt(funds.feeBalance)
  const hasFees = isOpening ? feeBalance >= BigInt(ASSET_CHANNEL_MIN_FEE_BALANCE) : feeBalance > 0n

  return (
    hasFees &&
    (step.takesAll ? confirmed > 0n && confirmed === all : confirmed >= BigInt(amountOf(step)))
  )
}

async function sendFromWallet(
  { context, node }: StepRun,
  step: OperationStepRecord,
  keep: KeepAttempt,
): Promise<SentStep> {
  const amount = step.takesAll ? { all: true as const } : amountOf(step)
  const transfer = walletTransferOf(context, { amount, assetId: step.assetId })
  const recipientAddress =
    step.kind === 'fee-balance'
      ? await node.newAssetAddress()
      : await nodeAddressFor(node, context.assetIds(), step.assetId)

  return context.wallet.send({ ...transfer, recipientAddress }, signed => keep({ signed }))
}

async function openChannel(
  { context, node }: StepRun,
  step: OperationStepRecord,
  keep: KeepAttempt,
): Promise<SentStep> {
  const swap = await node.swapService()

  if (!swap) throw new LightningError('not-found', 'The service has no swap node to open with.')

  await node.connectPeer({ address: swap.address, nodeId: swap.nodeId })
  await keep({ before: (await node.channels()).map(({ id }) => id) })

  // Announced, as light-app opens them.
  return node.openChannel({
    amount: amountOf(step),
    announce: true,
    peerId: swap.nodeId,
    providerAssetId: context.assetIds().toProvider(step.assetId),
  })
}

async function moveToFeeBalance(
  { node }: StepRun,
  step: OperationStepRecord,
  keep: KeepAttempt,
): Promise<SentStep> {
  const address = await node.newAssetAddress()

  await keep({ address })

  return node.withdraw({ address, amount: amountOf(step) })
}

async function sendToWallet(
  { context, node }: StepRun,
  step: OperationStepRecord,
  keep: KeepAttempt,
): Promise<SentStep> {
  const address = await context.wallet.receiveAddress()
  const before = (await node.transactions()).map(({ txid }) => txid)
  const amount = step.takesAll ? { all: true as const } : amountOf(step)

  return sendFromNode(node, context, { address, amount, assetId: step.assetId }, async call => {
    await keep({ address, before })

    return call()
  })
}

/** Makes the step's money call, once `keep` kept what finds it again. */
export async function sendStep(
  run: StepRun,
  operation: OperationRecord,
  step: OperationStepRecord,
  keep: KeepAttempt,
): Promise<SentStep> {
  switch (step.kind) {
    case 'top-up':
      return sendFromWallet(run, step, keep)
    case 'fee-balance':
      return isFromWallet(step)
        ? sendFromWallet(run, step, keep)
        : moveToFeeBalance(run, step, keep)
    case 'open':
      return openChannel(run, step, keep)
    case 'close': {
      await keep({})

      const { txids } = await run.node.closeChannel(channelIdOf(operation))

      return { txid: txids.at(-1) ?? null }
    }
    case 'withdraw':
      return sendToWallet(run, step, keep)
  }
}

/** Whether the money call that rejected with `error` may have gone out all the same. */
export function mayHaveSent(
  { context }: StepRun,
  step: OperationStepRecord,
  error: unknown,
): boolean {
  return isFromWallet(step)
    ? context.wallet.sendMayHaveBroadcast(error)
    : isProviderOutcomeUnknown(error)
}

/** The transaction that closed `channel`: it spends the channel's funding output. */
async function closingTxid(
  node: LightningNode,
  { fundingOutput, fundingTxid }: ProviderChannel,
): Promise<string | null> {
  const closing = (await node.transactions()).find(({ inputs }) =>
    inputs.some(({ index, txid }) => txid === fundingTxid && index === fundingOutput),
  )

  return closing?.txid ?? null
}

/** The node's transaction to the attempt's address, or a new one spending its own outputs. */
async function findNodeSend(
  { context, node }: StepRun,
  step: OperationStepRecord,
  { address, before }: StepAttempt,
): Promise<SentStep | null> {
  const isNativeToWallet = step.kind === 'withdraw' && step.assetId === context.assetIds().native

  // The asset wallet names the addresses its transactions pay, the Lightning wallet does not.
  if (!isNativeToWallet) {
    const paid = (await node.assetTransactions()).find(({ outputs }) =>
      outputs.some(output => output.address === address),
    )

    return paid ? { txid: paid.txid } : null
  }

  const [transactions, utxos] = await Promise.all([node.transactions(), node.utxos()])
  const ours = new Set(
    utxos.filter(({ wallet }) => wallet === 'lightning').map(({ txid, vout }) => `${txid}:${vout}`),
  )
  const known = new Set(before)
  const sent = transactions.find(
    ({ inputs, outputs, txid }) =>
      !known.has(txid) &&
      inputs.some(({ index, txid: spent }) => ours.has(`${spent}:${index}`)) &&
      (step.takesAll || outputs.some(({ amount }) => amount === step.amount)),
  )

  return sent ? { txid: sent.txid } : null
}

/**
 * Finds the transaction of an attempt whose answer never came: a wallet send is broadcast again
 * as signed, a node's call is looked for on the node. Null when the node shows no trace of it.
 */
export async function findSent(
  run: StepRun,
  operation: OperationRecord,
  step: OperationStepRecord,
  attempt: StepAttempt,
): Promise<SentStep | null> {
  if (attempt.signed) return run.context.wallet.broadcast(attempt.signed)

  switch (step.kind) {
    case 'open': {
      const known = new Set(attempt.before)
      const providerAssetId = run.context.assetIds().toProvider(step.assetId)
      const opened = (await run.node.channels()).find(
        channel =>
          !known.has(channel.id) &&
          channel.opener === 'local' &&
          channel.providerAssetId === providerAssetId,
      )

      return opened ? { channelId: opened.id, txid: opened.fundingTxid } : null
    }
    case 'close': {
      const channel = (await run.node.channels()).find(({ id }) => id === operation.channelId)

      if (!channel) return { txid: null }

      return channel.state === 'normal' || channel.state === 'opening'
        ? null
        : { txid: await closingTxid(run.node, channel) }
    }
    case 'top-up':
      // Never signed, so never sent.
      return null
    case 'fee-balance':
    case 'withdraw':
      return findNodeSend(run, step, attempt)
  }
}

/** Whether the node has the transaction in a block, in either of its wallets. */
async function isConfirmed(node: LightningNode, txid: string): Promise<boolean> {
  const [transactions, assetTransactions] = await Promise.all([
    node.transactions(),
    node.assetTransactions(),
  ])

  return [...transactions, ...assetTransactions].some(
    transaction => transaction.txid === txid && transaction.blockHeight !== null,
  )
}

/**
 * Whether the network finished the step: its transaction confirmed, the channel usable, or the
 * closed channel's money back on the node. Rejects when an opening channel closed instead.
 */
export async function isSettled(
  { node }: StepRun,
  operation: OperationRecord,
  step: OperationStepRecord,
): Promise<boolean> {
  if (step.kind !== 'open' && step.kind !== 'close') {
    return step.txid !== null && isConfirmed(node, step.txid)
  }

  const channel = (await node.channels()).find(({ id }) => id === operation.channelId)

  if (step.kind === 'close') return !channel || channel.state === 'closed'
  if (channel?.state === 'normal') return true
  if (channel?.state === 'opening') return false

  const isGone =
    channel !== undefined ||
    (await node.closedChannels()).some(({ id }) => id === operation.channelId)

  if (isGone) throw new LightningError('not-found', 'The channel closed before it opened.')

  return false
}

/**
 * What a closed channel gave back and the owner can move on: the closing transaction's outputs on
 * the node, or our side as it was for a close that came back another way, less the send's fee.
 */
export async function returnedAmount(
  { context, node }: StepRun,
  close: OperationStepRecord,
): Promise<string> {
  const ids = context.assetIds()
  const providerAssetId = ids.toProvider(close.assetId)
  const [money, utxos] = await Promise.all([readNodeMoney(node, ids), node.utxos()])
  const landed = utxos
    .filter(utxo => utxo.txid === close.txid && utxo.providerAssetId === providerAssetId)
    .reduce((total, utxo) => total + BigInt(utxo.amount), 0n)
  const isNative = close.assetId === ids.native
  const back = (landed > 0n ? landed : BigInt(amountOf(close))) - (isNative ? money.sendFee : 0n)
  const free = isNative ? money.nativeFree : money.uncommitted(providerAssetId)
  const amount = wholeUnits(back < free ? back : free)

  return (amount > 0n ? amount : 0n).toString()
}
