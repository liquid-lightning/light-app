/**
 * Lightning over `walletCore.lightning`, one account on one network at a time
 * (`LightningScope`, which every key, query and mutation names).
 *
 * - `lightningKeys`: cache identities, in the wallet module's layout
 *   (`['wallet', 'lightning', accountGroupId, chainId, …]`), so the wallet's
 *   own cleanup on lock, account removal and network edits drops them too.
 * - `lightningQueries`: every read. Node data refreshes every 30 s while a
 *   screen shows it (light-app's auto-refresh); a node coming up, a pending
 *   payment and an unpaid invoice poll faster.
 * - `lightningMutations`: every write and every review, each stating its cache
 *   effects. Moves of money take an idempotency key (`@/api/idempotency-key`):
 *   one per submitted move, kept when that move is retried.
 * - Lifecycle: core `lightningChanged` refetches the account's Lightning data,
 *   a finished wallet sync refetches its Lightning activity and balances, and
 *   the app leaving the foreground suspends node connections.
 */
import {
  pendingTransfersStorageKey,
  type CreateInvoiceInput,
  type FeeBalanceTopUpInput,
  type InspectWithdrawInput,
  isLightningError,
  type LightningScope,
  type LightningService,
  type LightningStatus,
  type NodeSendInput,
  type OpenChannelInput,
  type PayInput,
  type QuotePaymentInput,
  type RouteCheckInput,
  type TopUpInput,
  type TransferQuote,
  type WithdrawInput,
} from '@repo/wallet-core'
import { infiniteQueryOptions, mutationOptions, queryOptions } from '@tanstack/react-query'
import { AppState } from 'react-native'

import { queryClient } from '@/api/client'
import { onWalletSynced, walletKeys } from '@/api/modules/wallet'
import { walletCore } from '@/core/wallet'

// light-app refreshes what the visible screen shows every 30 s (`Components.kt:106`).
const LIGHTNING_POLL_MS = 30_000
// light-app polls a node coming up every 1.5 s, for at most 90 s (`WalletRepository.kt:405`);
// after that the node reports its own failure, so the usual refresh takes over.
const NODE_COMING_UP_POLL_MS = 1_500
const NODE_COMING_UP_MAX_MS = 90_000
// A payment in flight and an invoice waiting to be paid change without any other signal.
const AWAITED_OUTCOME_POLL_MS = 3_000

type StatusMode = Parameters<LightningService['status']>[1]

export const lightningKeys = {
  all: [...walletKeys.all, 'lightning'] as const,
  scope: ({ accountGroupId, chainId }: LightningScope) =>
    [...lightningKeys.all, accountGroupId, chainId] as const,
  availability: (scope: LightningScope) => [...lightningKeys.scope(scope), 'availability'] as const,
  status: (scope: LightningScope, mode: StatusMode) =>
    [...lightningKeys.scope(scope), 'status', mode] as const,
  assets: (scope: LightningScope) => [...lightningKeys.scope(scope), 'assets'] as const,
  balances: (scope: LightningScope) => [...lightningKeys.scope(scope), 'balances'] as const,
  paymentInput: (scope: LightningScope, text: string) =>
    [...lightningKeys.scope(scope), 'payment-input', text] as const,
  invoices: (scope: LightningScope) => [...lightningKeys.scope(scope), 'invoices'] as const,
  invoice: (scope: LightningScope, paymentHash: string) =>
    [...lightningKeys.scope(scope), 'invoice', paymentHash] as const,
  quote: (scope: LightningScope, input: QuotePaymentInput) =>
    [...lightningKeys.scope(scope), 'quote', input] as const,
  payment: (scope: LightningScope, paymentHash: string) =>
    [...lightningKeys.scope(scope), 'payment', paymentHash] as const,
  activity: (scope: LightningScope) => [...lightningKeys.scope(scope), 'activity'] as const,
  activityFeed: (scope: LightningScope, rawAssetId: string | null) =>
    [...lightningKeys.activity(scope), rawAssetId] as const,
  channels: (scope: LightningScope) => [...lightningKeys.scope(scope), 'channels'] as const,
  node: (scope: LightningScope) => [...lightningKeys.scope(scope), 'node'] as const,
  utxos: (scope: LightningScope) => [...lightningKeys.scope(scope), 'utxos'] as const,
  withdrawReview: (scope: LightningScope, input: InspectWithdrawInput) =>
    [...lightningKeys.scope(scope), 'withdraw-review', input] as const,
  nodeReceiveAddress: (scope: LightningScope, rawAssetId: string) =>
    [...lightningKeys.scope(scope), 'node-receive-address', rawAssetId] as const,
  nodeHistory: (scope: LightningScope) => [...lightningKeys.scope(scope), 'node-history'] as const,
  feeBalance: (scope: LightningScope) => [...lightningKeys.scope(scope), 'fee-balance'] as const,
  swapService: (scope: LightningScope) => [...lightningKeys.scope(scope), 'swap-service'] as const,
  faucet: (scope: LightningScope, rawAssetId: string) =>
    [...lightningKeys.scope(scope), 'faucet', rawAssetId] as const,
  mutations: () => [...lightningKeys.all, 'mutation'] as const,
}

// Only failures that can pass on their own are retried: the service out of
// reach or the node still waking. Every other code is the answer.
queryClient.setQueryDefaults(lightningKeys.all, {
  retry: (failureCount, error) =>
    failureCount < 2 &&
    (!isLightningError(error) || error.code === 'transport' || error.code === 'unavailable'),
})

const isUnlocked = () => walletCore.session.getStatus().isUnlocked

/** Starting or waking for less than light-app's 90 s wait, or connecting. */
function isComingUp(status: LightningStatus | undefined) {
  if (status?.state === 'connecting') return true
  if (status?.state !== 'starting' && status?.state !== 'waking') return false

  return Date.now() - status.since < NODE_COMING_UP_MAX_MS
}

// Reads that a change of the node's data leaves alone: the status follows the
// node by its own polling and writes (refetching it on a failed write would
// swap a mounted flow for the node's state), and every read of a node receive
// address derives a new one.
const NOT_NODE_DATA: Record<string, true> = {
  availability: true,
  status: true,
  'node-receive-address': true,
}

// A failed write may still have changed the node (a payment or a send of
// unknown outcome), so the account's Lightning data is read again. A
// successful one emits `lightningChanged`, which does the same.
function invalidateNodeData(scope: LightningScope) {
  if (!isUnlocked()) return

  const scopeKey = lightningKeys.scope(scope)

  return queryClient.invalidateQueries({
    queryKey: scopeKey,
    predicate: ({ queryKey }) => {
      const part = queryKey[scopeKey.length]

      return typeof part !== 'string' || !Object.hasOwn(NOT_NODE_DATA, part)
    },
  })
}

/** Pull-to-refresh: the account's node data read again (light-app's funds, invoices and payments). */
export const refreshLightningData = invalidateNodeData

// Enable and recreate change the node's status itself, which is read again with its data.
function invalidateStatus(scope: LightningScope) {
  if (!isUnlocked()) return

  return queryClient.invalidateQueries({
    queryKey: [...lightningKeys.scope(scope), 'status'],
  })
}

// The wallet side of a move between the wallet and the node: its balance
// changes, and the activity and held coins follow once the sync finishes.
function invalidateWalletBalance(scope: LightningScope) {
  if (!isUnlocked()) return

  return queryClient.invalidateQueries({ queryKey: walletKeys.portfolio(scope) })
}

// Enable and recreate return the woken node's status: it becomes the active
// read, and the passive one (the gate every Lightning surface reads) is read
// again, since it was `off` before an enable.
function writeNodeStatus(scope: LightningScope, status: LightningStatus) {
  if (!isUnlocked()) return

  queryClient.setQueryData(lightningKeys.status(scope, 'active'), status)
  void queryClient.invalidateQueries({ queryKey: lightningKeys.status(scope, 'passive') })
}

export const lightningQueries = {
  // Whether the network has a Lightning service; changes only with the network's
  // config, whose edits drop the network's queries.
  availability: (scope: LightningScope) =>
    queryOptions({
      queryKey: lightningKeys.availability(scope),
      queryFn: () => walletCore.lightning.availability(scope),
      staleTime: Infinity,
    }),
  // `passive` reads the stored phase and never wakes the node (gates and lists);
  // `active` wakes it and reads readiness. Failures are statuses, not rejections.
  status: (scope: LightningScope, mode: StatusMode) =>
    queryOptions({
      queryKey: lightningKeys.status(scope, mode),
      queryFn: () => walletCore.lightning.status(scope, mode),
      refetchInterval: query =>
        isComingUp(query.state.data) ? NODE_COMING_UP_POLL_MS : LIGHTNING_POLL_MS,
      // Coming back to the app is when light-app connects again.
      refetchOnWindowFocus: true,
    }),
  assets: (scope: LightningScope) =>
    queryOptions({
      queryKey: lightningKeys.assets(scope),
      queryFn: () => walletCore.lightning.assets(scope),
    }),
  balances: (scope: LightningScope) =>
    queryOptions({
      queryKey: lightningKeys.balances(scope),
      queryFn: () => walletCore.lightning.balances(scope),
      refetchInterval: LIGHTNING_POLL_MS,
      refetchOnWindowFocus: true,
    }),
  // What a pasted or scanned Send input is. The same text on the same network
  // always reads the same; the caller debounces typing.
  paymentInput: (scope: LightningScope, text: string) =>
    queryOptions({
      queryKey: lightningKeys.paymentInput(scope, text),
      queryFn: () => walletCore.lightning.parsePaymentInput(scope, text),
      staleTime: Infinity,
    }),
  // Created invoices, every status, newest first.
  invoices: (scope: LightningScope) =>
    queryOptions({
      queryKey: lightningKeys.invoices(scope),
      queryFn: () => walletCore.lightning.invoices(scope),
    }),
  invoice: (scope: LightningScope, paymentHash: string) =>
    queryOptions({
      queryKey: lightningKeys.invoice(scope, paymentHash),
      queryFn: () => walletCore.lightning.invoice(scope, paymentHash),
      refetchInterval: query =>
        query.state.data?.status === 'unpaid' ? AWAITED_OUTCOME_POLL_MS : false,
    }),
  // The price moves with the provider's pairs, which it polls every 30 s.
  quote: (scope: LightningScope, input: QuotePaymentInput) =>
    queryOptions({
      queryKey: lightningKeys.quote(scope, input),
      queryFn: () => walletCore.lightning.quotePayment(scope, input),
      refetchInterval: LIGHTNING_POLL_MS,
    }),
  // A pending payment resolves from the node; polled until it does.
  payment: (scope: LightningScope, paymentHash: string) =>
    queryOptions({
      queryKey: lightningKeys.payment(scope, paymentHash),
      queryFn: () => walletCore.lightning.payment(scope, paymentHash),
      refetchInterval: query =>
        query.state.data?.status === 'pending' ? AWAITED_OUTCOME_POLL_MS : false,
    }),
  // The account's whole activity: every wallet transaction (of one asset, or
  // all with null) merged with Lightning payments and paid invoices, pending
  // first, a page at a time.
  activity: (scope: LightningScope, rawAssetId: string | null) =>
    infiniteQueryOptions({
      queryKey: lightningKeys.activityFeed(scope, rawAssetId),
      initialPageParam: null as string | null,
      queryFn: ({ pageParam }) =>
        walletCore.lightning.activity(scope, pageParam, { walletEntries: 'all', rawAssetId }),
      getNextPageParam: lastPage => lastPage.nextCursor,
      refetchInterval: LIGHTNING_POLL_MS,
      refetchOnWindowFocus: true,
    }),
  channels: (scope: LightningScope) =>
    queryOptions({
      queryKey: lightningKeys.channels(scope),
      queryFn: () => walletCore.lightning.advanced.channels(scope),
    }),
  node: (scope: LightningScope) =>
    queryOptions({
      queryKey: lightningKeys.node(scope),
      queryFn: () => walletCore.lightning.advanced.node(scope),
    }),
  utxos: (scope: LightningScope) =>
    queryOptions({
      queryKey: lightningKeys.utxos(scope),
      queryFn: () => walletCore.lightning.advanced.utxos(scope),
    }),
  // What a withdrawal or a node send of the input can take: the node's
  // confirmed funds, the reserve it keeps, the fee balance an asset needs.
  withdrawReview: (scope: LightningScope, input: InspectWithdrawInput) =>
    queryOptions({
      queryKey: lightningKeys.withdrawReview(scope, input),
      queryFn: () => walletCore.lightning.inspectWithdraw(scope, input),
    }),
  // Every read derives a fresh address (light-app derives one as its sheet
  // opens): read once per showing, never again on its own, and dropped once
  // nothing shows it. "New address" is a refetch.
  nodeReceiveAddress: (scope: LightningScope, rawAssetId: string) =>
    queryOptions({
      queryKey: lightningKeys.nodeReceiveAddress(scope, rawAssetId),
      queryFn: () => walletCore.lightning.advanced.nodeReceiveAddress(scope, rawAssetId),
      staleTime: Infinity,
      gcTime: 0,
    }),
  // Both node wallets merged by txid, unconfirmed then newest first.
  nodeHistory: (scope: LightningScope) =>
    queryOptions({
      queryKey: lightningKeys.nodeHistory(scope),
      queryFn: () => walletCore.lightning.advanced.nodeHistory(scope),
    }),
  feeBalance: (scope: LightningScope) =>
    queryOptions({
      queryKey: lightningKeys.feeBalance(scope),
      queryFn: () => walletCore.lightning.advanced.feeBalance(scope),
    }),
  // The only peer a channel opens with; null when the server has none configured.
  swapService: (scope: LightningScope) =>
    queryOptions({
      queryKey: lightningKeys.swapService(scope),
      queryFn: () => walletCore.lightning.advanced.swapService(scope),
    }),
  // Test networks only (`not-available` elsewhere).
  faucet: (scope: LightningScope, rawAssetId: string) =>
    queryOptions({
      queryKey: lightningKeys.faucet(scope, rawAssetId),
      queryFn: () => walletCore.lightning.advanced.faucet(scope, rawAssetId),
    }),
}

/**
 * Lets a new idempotency key pay the BOLT12 `request` again after an earlier payment of it
 * ended unknown; the user checked Activity first. The earlier key keeps rejecting.
 */
export const clearUnresolvedPayment = (scope: LightningScope, request: string) =>
  walletCore.lightning.clearUnresolvedPayment(scope, request)

// Each factory takes the scope its cache effects name. Writes the core
// announces with `lightningChanged` refetch the node's data through that
// event on success, and through `invalidateNodeData` on failure.
export const lightningMutations = {
  // Attaches the account's node, or registers one only when none exists.
  enable: (scope: LightningScope) =>
    mutationOptions({
      mutationKey: [...lightningKeys.mutations(), 'enable'] as const,
      mutationFn: () => walletCore.lightning.enable(scope),
      onSuccess: ({ status }) => writeNodeStatus(scope, status),
      onError: () => {
        void invalidateStatus(scope)
        void invalidateNodeData(scope)
      },
    }),
  // Only from `failed: node-failed`.
  recreateNode: (scope: LightningScope) =>
    mutationOptions({
      mutationKey: [...lightningKeys.mutations(), 'recreate-node'] as const,
      mutationFn: () => walletCore.lightning.recreateNode(scope),
      onSuccess: status => writeNodeStatus(scope, status),
      onError: () => {
        void invalidateStatus(scope)
        void invalidateNodeData(scope)
      },
    }),
  // The core emits no event for a new invoice: the cache takes the returned one.
  createInvoice: (scope: LightningScope) =>
    mutationOptions({
      mutationKey: [...lightningKeys.mutations(), 'create-invoice'] as const,
      mutationFn: (input: CreateInvoiceInput) => walletCore.lightning.createInvoice(scope, input),
      onSuccess: invoice => {
        if (!isUnlocked()) return

        queryClient.setQueryData(lightningKeys.invoice(scope, invoice.paymentHash), invoice)
        void queryClient.invalidateQueries({ queryKey: lightningKeys.invoices(scope) })
      },
    }),
  // An unknown outcome is `pending`, never `failed`; `lightningQueries.payment`
  // follows it from the node. A failed payment is a result, not a rejection:
  // the payment and the activity listing it are read again.
  pay: (scope: LightningScope) =>
    mutationOptions({
      mutationKey: [...lightningKeys.mutations(), 'pay'] as const,
      mutationFn: (input: PayInput) => walletCore.lightning.pay(scope, input),
      onSuccess: result => {
        if (result.status !== 'failed' || !isUnlocked()) return

        void queryClient.invalidateQueries({
          queryKey: lightningKeys.payment(scope, result.paymentHash),
        })
        void queryClient.invalidateQueries({ queryKey: lightningKeys.activity(scope) })
      },
      onError: () => invalidateNodeData(scope),
    }),
  // A wallet send to a fresh node address, quoted at each fee speed; a review, nothing to cache.
  inspectTopUp: (scope: LightningScope) =>
    mutationOptions({
      mutationKey: [...lightningKeys.mutations(), 'inspect-top-up'] as const,
      mutationFn: (input: Pick<TopUpInput, 'amount' | 'rawAssetId'>) =>
        walletCore.lightning.inspectTopUp(scope, input),
    }),
  // Wallet → node, at one of `inspectTopUp`'s quotes. The wallet's balance is
  // read again however the send ended: a failed broadcast may still have
  // reached the network. A sent top-up stays pending in the wallet's activity,
  // at the quote's amount (what a send-all moves too), as a wallet send does,
  // until the scan shows its txid.
  topUp: (scope: LightningScope) =>
    mutationOptions({
      mutationKey: [...lightningKeys.mutations(), 'top-up'] as const,
      mutationFn: ({ input }: { input: TopUpInput; quote: TransferQuote }) =>
        walletCore.lightning.topUp(scope, input),
      onSuccess: async ({ txid }, { input: { rawAssetId }, quote }) => {
        if (!isUnlocked()) return

        await walletCore.pendingTransfers.add(
          pendingTransfersStorageKey(scope.accountGroupId, scope.chainId),
          { amountSats: quote.amount, createdAt: Date.now(), rawAssetId, txid },
        )
      },
      onError: () => invalidateNodeData(scope),
      onSettled: () => invalidateWalletBalance(scope),
    }),
  // What a withdrawal can take, read when the form is submitted; a review,
  // nothing to cache (`lightningQueries.withdrawReview` reads it for a page).
  inspectWithdraw: (scope: LightningScope) =>
    mutationOptions({
      mutationKey: [...lightningKeys.mutations(), 'inspect-withdraw'] as const,
      mutationFn: (input: InspectWithdrawInput) =>
        walletCore.lightning.inspectWithdraw(scope, input),
    }),
  // Node → wallet: the funds land in the wallet, which reads its balance again.
  withdraw: (scope: LightningScope) =>
    mutationOptions({
      mutationKey: [...lightningKeys.mutations(), 'withdraw'] as const,
      mutationFn: (input: WithdrawInput) => walletCore.lightning.withdraw(scope, input),
      onError: () => invalidateNodeData(scope),
      onSettled: () => invalidateWalletBalance(scope),
    }),
  openChannel: (scope: LightningScope) =>
    mutationOptions({
      mutationKey: [...lightningKeys.mutations(), 'open-channel'] as const,
      mutationFn: (input: OpenChannelInput) => walletCore.lightning.openChannel(scope, input),
      onError: () => invalidateNodeData(scope),
    }),
  closeChannel: (scope: LightningScope) =>
    mutationOptions({
      mutationKey: [...lightningKeys.mutations(), 'close-channel'] as const,
      mutationFn: (channelId: string) =>
        walletCore.lightning.advanced.closeChannel(scope, channelId),
      onError: () => invalidateNodeData(scope),
    }),
  nodeSend: (scope: LightningScope) =>
    mutationOptions({
      mutationKey: [...lightningKeys.mutations(), 'node-send'] as const,
      mutationFn: (input: NodeSendInput) => walletCore.lightning.advanced.nodeSend(scope, input),
      onError: () => invalidateNodeData(scope),
    }),
  // A dry run the user starts; nothing to cache.
  routeCheck: (scope: LightningScope) =>
    mutationOptions({
      mutationKey: [...lightningKeys.mutations(), 'route-check'] as const,
      mutationFn: (input: RouteCheckInput) =>
        walletCore.lightning.advanced.routeCheck(scope, input),
    }),
  topUpFeeBalance: (scope: LightningScope) =>
    mutationOptions({
      mutationKey: [...lightningKeys.mutations(), 'top-up-fee-balance'] as const,
      mutationFn: (input: FeeBalanceTopUpInput) =>
        walletCore.lightning.advanced.topUpFeeBalance(scope, input),
      onError: () => invalidateNodeData(scope),
    }),
  // A claim emits `lightningChanged`; a refusal returns the faucet as read
  // after it, which the cache takes.
  claimFaucet: (scope: LightningScope) =>
    mutationOptions({
      mutationKey: [...lightningKeys.mutations(), 'claim-faucet'] as const,
      mutationFn: (rawAssetId: string) =>
        walletCore.lightning.advanced.claimFaucet(scope, rawAssetId),
      onSuccess: (result, rawAssetId) => {
        if (result.status !== 'refused' || !isUnlocked()) return

        queryClient.setQueryData(lightningKeys.faucet(scope, rawAssetId), result.faucet)
      },
      onError: (_error, rawAssetId) => {
        if (!isUnlocked()) return

        void queryClient.invalidateQueries({ queryKey: lightningKeys.faucet(scope, rawAssetId) })
      },
    }),
}

// Core changes the cache cannot observe otherwise. A lock needs nothing here:
// the wallet module drops every key under `walletKeys.all`, these included.
walletCore.events.on('lightningChanged', ({ accountGroupId, chainId }) => {
  if (!accountGroupId || !chainId) return

  void invalidateNodeData({ accountGroupId, chainId } as LightningScope)
})

// The merged activity lists the wallet's transactions, and a top-up reaches
// the node through the chain: a finished wallet sync
// reads both again.
onWalletSynced(scope => {
  if (!isUnlocked()) return

  void queryClient.invalidateQueries({ queryKey: lightningKeys.activity(scope) })
  void queryClient.invalidateQueries({ queryKey: lightningKeys.balances(scope) })
})

// light-app drops the node connection when the app leaves the foreground
// (`WalletRepository.kt:262`); the core keeps one with a payment in flight.
// Coming back refetches the shown statuses, which connect again.
AppState.addEventListener('change', next => {
  if (next === 'background') walletCore.lightning.suspend()
})
