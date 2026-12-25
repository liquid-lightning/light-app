import {
  isRecoveryPhraseExistsError,
  pendingTransfersStorageKey,
  type AccountGroupId,
  type AccountHoldings,
  type AccountGroupRecord,
  type AccountsState,
  type ActivityPage,
  type AddChainInput,
  type AssetId,
  type ChainId,
  type ChainRecord,
  type ChainsState,
  type CreateAccountInput,
  type EstimateMaxSendInput,
  type HoldingsSourceState,
  type ImportAccountInput,
  type InspectTransferInput,
  type RemoveAccountInput,
  type RemoveChainInput,
  type RemoveWalletInput,
  type RenameAccountInput,
  type RevealRecoveryPhraseInput,
  type SendTransferInput,
  type SetChainShownInput,
  type SetSelectedAccountInput,
  type SetTestNetworksInput,
  type TransferQuote,
  type UpdateChainInput,
  type WalletScope,
} from '@repo/wallet-core'
import {
  type InfiniteData,
  infiniteQueryOptions,
  mutationOptions,
  queryOptions,
  useQuery,
} from '@tanstack/react-query'

import { queryClient } from '@/api/client'
import { logger } from '@/core/logging'
import { walletCore } from '@/core/wallet'
import { localAuthStore } from '@/store/modules/local-auth'
import { walletSessionStore } from '@/store/modules/wallet-session'

const log = logger.child({ module: 'wallet-api' })

// `holdings.get` returns the cached holdings and reads each stale source in the
// background, announcing each read as it lands; the core runs no timers, so polling
// is what lets a source go stale and read again. A source not landed yet (a node
// coming up) or reading again (a background sync) reads every 1.5 s, so its end
// shows promptly; a failed one as soon as the core retries it.
const HOLDINGS_BUSY_POLL_MS = 1_500
const HOLDINGS_FAILED_POLL_MS = 5_000
const HOLDINGS_IDLE_POLL_MS = 20_000
// Held transactions disappear once the chain knows them; only the backend can say.
const HELD_TRANSACTIONS_POLL_MS = 30_000

/**
 * Every account and network pair (`WalletScope`) has its own activity, held
 * transactions and pending transfers; every call names its
 * scope, and so does every key. Holdings are per account, over the networks
 * shown, which their key names too.
 */
export const walletKeys = {
  all: ['wallet'] as const,
  accounts: () => [...walletKeys.all, 'accounts'] as const,
  chains: () => [...walletKeys.all, 'chains'] as const,
  holdingsLists: () => [...walletKeys.all, 'holdings'] as const,
  accountHoldings: (accountGroupId: AccountGroupId) =>
    [...walletKeys.holdingsLists(), accountGroupId] as const,
  holdings: (accountGroupId: AccountGroupId, chainIds: readonly ChainId[]) =>
    [...walletKeys.accountHoldings(accountGroupId), chainIds] as const,
  // Under the account's holdings, so whatever reads those again reads this again.
  heldCount: ({ accountGroupId, chainId }: WalletScope) =>
    [...walletKeys.accountHoldings(accountGroupId), 'held-count', chainId] as const,
  activities: () => [...walletKeys.all, 'activity'] as const,
  scopeActivities: ({ accountGroupId, chainId }: WalletScope) =>
    [...walletKeys.activities(), accountGroupId, chainId] as const,
  activity: (scope: WalletScope, assetId: AssetId) =>
    [...walletKeys.scopeActivities(scope), assetId] as const,
  heldTransactionLists: () => [...walletKeys.all, 'held-transactions'] as const,
  heldTransactions: ({ accountGroupId, chainId }: WalletScope) =>
    [...walletKeys.heldTransactionLists(), accountGroupId, chainId] as const,
  pendingTransferLists: () => [...walletKeys.all, 'pending-transfers'] as const,
  pendingTransfers: ({ accountGroupId, chainId }: WalletScope) =>
    [...walletKeys.pendingTransferLists(), accountGroupId, chainId] as const,
  dappSessions: () => [...walletKeys.all, 'dapp-sessions'] as const,
  receiveAddresses: () => [...walletKeys.all, 'receive-address'] as const,
  receiveAddress: ({ accountGroupId, chainId }: WalletScope) =>
    [...walletKeys.receiveAddresses(), accountGroupId, chainId] as const,
  paymentInput: ({ accountGroupId, chainId }: WalletScope, text: string) =>
    [...walletKeys.all, 'payment-input', accountGroupId, chainId, text] as const,
  mutations: () => [...walletKeys.all, 'mutation'] as const,
  openSession: () => [...walletKeys.mutations(), 'open-session'] as const,
}

const syncedListeners = new Set<(scope: WalletScope) => void>()

/**
 * Runs `listener` whenever a wallet sync of a scope finished (the holdings'
 * on-chain `syncedAt` moved): for other sources whose data follows the chain.
 * Returns the unsubscribe.
 */
export function onWalletSynced(listener: (scope: WalletScope) => void) {
  syncedListeners.add(listener)

  return () => void syncedListeners.delete(listener)
}

// A finished sync changes what the scan holds: the activity read from it, the
// held transactions it no longer counts and the receive address, which moves
// on once the scan sees it used.
function invalidateSyncedData(scope: WalletScope) {
  void queryClient.invalidateQueries({ queryKey: walletKeys.scopeActivities(scope) })
  void queryClient.invalidateQueries({ queryKey: walletKeys.heldTransactions(scope) })
  void queryClient.invalidateQueries({ queryKey: walletKeys.receiveAddress(scope) })

  for (const listener of syncedListeners) listener(scope)
}

/** The selection holdings are read for: the account, on every network shown. */
type HoldingsSelection = Pick<WalletSelection, 'accountGroup' | 'selected'>

const holdingsKeyOf = ({ accountGroup, selected }: HoldingsSelection) =>
  walletKeys.holdings(
    accountGroup.id,
    selected.map(({ chain }) => chain.id),
  )

const onchainSyncedAt = (chain: AccountHoldings['chains'][number] | undefined) =>
  chain?.sources.onchain?.state === 'ready' ? chain.sources.onchain.syncedAt : null

// A finished sync moves a network's on-chain `syncedAt`: what follows the scan
// reads again. Compared with the holdings in the cache under `queryKey`.
function landHoldings(queryKey: readonly unknown[], holdings: AccountHoldings) {
  const previous = queryClient.getQueryData<AccountHoldings>(queryKey)

  for (const chain of holdings.chains) {
    const before = previous?.chains.find(candidate => candidate.chainId === chain.chainId)

    if (before && onchainSyncedAt(before) === onchainSyncedAt(chain)) continue

    invalidateSyncedData({ accountGroupId: holdings.accountGroupId, chainId: chain.chainId })
  }

  return holdings
}

/** Whether a source's last read failed, with an older one still shown or with none. */
export const isFailedSource = (state: HoldingsSourceState | null | undefined) =>
  state?.state === 'error' || (state?.state === 'ready' && state.error !== null)

/** How soon the holdings read again: sooner while a source reads or failed. */
function holdingsPollMs(holdings: AccountHoldings | undefined) {
  const states = (holdings?.chains ?? []).flatMap(chain => Object.values(chain.sources))
  const isBusy = states.some(
    state => state?.state === 'loading' || (state?.state === 'ready' && state.isRefreshing),
  )

  if (isBusy) return HOLDINGS_BUSY_POLL_MS
  if (states.some(isFailedSource)) return HOLDINGS_FAILED_POLL_MS

  return HOLDINGS_IDLE_POLL_MS
}

/**
 * A wallet's recovery phrase. The caller confirms local auth
 * first; the phrase is never cached and lives only in the screen showing it.
 */
export function revealRecoveryPhrase(input: RevealRecoveryPhraseInput) {
  return walletCore.accounts.revealRecoveryPhrase(input)
}

// Creating, importing or removing accounts can move the selection: the
// accounts list comes from the returned state.
function writeAccountsState(state: AccountsState) {
  if (!walletCore.session.getStatus().isUnlocked) return

  queryClient.setQueryData(walletQueries.accounts().queryKey, state)
}

// Connected dapps change through the dapp core as well as through this
// module; a locked wallet has none to refetch.
function invalidateDappSessions() {
  if (!walletCore.session.getStatus().isUnlocked) return

  return queryClient.invalidateQueries({ queryKey: walletKeys.dappSessions() })
}

// A removed account's (or wallet's) data leaves the cache with it. Scoped keys
// carry the account group id right after their list label.
function removeAccountGroupQueries(accountGroupIds: readonly AccountGroupId[]) {
  const removed = new Set<unknown>(accountGroupIds)

  queryClient.removeQueries({
    queryKey: walletKeys.all,
    predicate: query => removed.has(query.queryKey[2]),
  })
}

// Ends a removal, however it went: the accounts come back from the core, and a
// selection they no longer hold moves to the first account. The removal's own
// outcome stands, so a failure here is only logged.
async function verifySelectedAccount() {
  if (!walletCore.session.getStatus().isUnlocked) return

  try {
    await queryClient.invalidateQueries({ queryKey: walletKeys.accounts() })

    const { accountGroups, selectedAccountGroupId } = await queryClient.query(
      walletQueries.accounts(),
    )
    const [first] = accountGroups

    if (!first || accountGroups.some(group => group.id === selectedAccountGroupId)) return

    await queryClient
      .getMutationCache()
      .build(queryClient, walletMutations.selectAccount())
      .execute({ accountGroupId: first.id })
  } catch (error) {
    log.error('Verifying the selected account after a removal failed', error)
  }
}

export const walletQueries = {
  // Accounts and networks change only through core events and this module's
  // mutations, which keep the cache current.
  accounts: () =>
    queryOptions({
      queryKey: walletKeys.accounts(),
      queryFn: async () => walletCore.accounts.getState(),
      staleTime: Infinity,
    }),
  chains: () =>
    queryOptions({
      queryKey: walletKeys.chains(),
      queryFn: () => walletCore.chains.getState(),
      staleTime: Infinity,
    }),
  // Every connected dapp of every account. The core's `dappSessionsUpdated`
  // (a dapp connects, changes or leaves) and `accountsChanged` refetch it.
  dappSessions: () =>
    queryOptions({
      queryKey: walletKeys.dappSessions(),
      queryFn: () => walletCore.dappSessions.list(),
    }),
  // What the account holds on every network shown, from every source:
  // the one read of the account's assets. `holdingsChanged` refetches as each
  // source lands; a lock drops it with every wallet key.
  holdings: (selection: HoldingsSelection) => {
    const queryKey = holdingsKeyOf(selection)

    return queryOptions({
      queryKey,
      queryFn: async () =>
        landHoldings(queryKey, await walletCore.holdings.get(selection.accountGroup.id)),
      refetchInterval: query => holdingsPollMs(query.state.data),
      // Returning to the app is when balances are expected to catch up.
      refetchOnWindowFocus: true,
    })
  },
  // How many assets the account held on a network when it was last read, shown now or not.
  heldCount: (scope: WalletScope) =>
    queryOptions({
      queryKey: walletKeys.heldCount(scope),
      queryFn: () => walletCore.holdings.countHeld(scope),
    }),
  // Reads the last scan, so it changes only when a sync finishes.
  activity: (scope: WalletScope, assetId: AssetId) =>
    infiniteQueryOptions({
      queryKey: walletKeys.activity(scope, assetId),
      initialPageParam: null as string | null,
      queryFn: ({ pageParam }) => walletCore.wallet.activity(scope, { cursor: pageParam, assetId }),
      getNextPageParam: lastPage => lastPage.nextCursor,
      staleTime: Infinity,
    }),
  heldTransactions: (scope: WalletScope) =>
    queryOptions({
      queryKey: walletKeys.heldTransactions(scope),
      queryFn: () => walletCore.wallet.heldTransactions.list(scope),
      refetchInterval: HELD_TRANSACTIONS_POLL_MS,
    }),
  // In memory and announced through the store's own subscription.
  pendingTransfers: (scope: WalletScope) =>
    queryOptions({
      queryKey: walletKeys.pendingTransfers(scope),
      queryFn: () =>
        walletCore.pendingTransfers.load(
          pendingTransfersStorageKey(scope.accountGroupId, scope.chainId),
        ),
      staleTime: Infinity,
    }),
  // The first unused address of the last scan, so it changes only when a sync finishes.
  receiveAddress: (scope: WalletScope) =>
    queryOptions({
      queryKey: walletKeys.receiveAddress(scope),
      queryFn: () => walletCore.wallet.receiveAddress(scope),
      staleTime: Infinity,
    }),
  // An address or a payment URI as a transfer on the scope's chain reads it. The same text on
  // the same network always reads the same, so a form's validation and its prefill share one read.
  paymentInput: (scope: WalletScope, text: string) =>
    queryOptions({
      queryKey: walletKeys.paymentInput(scope, text),
      queryFn: () => walletCore.wallet.parsePaymentInput(scope, text),
      staleTime: Infinity,
      // Read on every edit: a failure is shown at once, and the next edit reads again.
      retry: false,
    }),
}

export const walletMutations = {
  // Opens the session once local auth has passed: stores the wallet onboarding
  // produced (`isCreating`), or unlocks the stored one. Each local-auth success
  // starts one; the session gate shows the latest. That one stays in the cache
  // however long its failure is on screen, and is dropped when the next starts.
  // A repeated store joins the first through the pending wallet's idempotency key.
  openSession: (isCreating: boolean) =>
    mutationOptions({
      mutationKey: walletKeys.openSession(),
      mutationFn: () =>
        isCreating ? walletSessionStore.commitPendingWallet() : walletSessionStore.unlock(),
      // Local work on the device: it never waits for a connection.
      networkMode: 'always',
      gcTime: Infinity,
      onMutate: (_variables, { client }) => {
        const cache = client.getMutationCache()

        for (const mutation of cache.findAll({ mutationKey: walletKeys.openSession() })) {
          if (mutation.state.status !== 'pending') cache.remove(mutation)
        }
      },
      meta: {
        logContext: {
          message: isCreating ? 'Storing the wallet failed' : 'Unlocking the wallet session failed',
        },
      },
    }),
  selectAccount: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'select-account'] as const,
      mutationFn: (input: SetSelectedAccountInput) => walletCore.accounts.setSelected(input),
      onSuccess: state => {
        if (!walletCore.session.getStatus().isUnlocked) return

        queryClient.setQueryData(walletQueries.accounts().queryKey, state)
      },
    }),
  // The core emits no event for a rename.
  renameAccount: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'rename-account'] as const,
      mutationFn: (input: RenameAccountInput) => walletCore.accounts.rename(input),
      onSuccess: state => {
        if (!walletCore.session.getStatus().isUnlocked) return

        queryClient.setQueryData(walletQueries.accounts().queryKey, state)
      },
    }),
  // Derives the next account from the given wallet and selects it.
  createAccount: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'create-account'] as const,
      mutationFn: (input: CreateAccountInput) => walletCore.accounts.createAccount(input),
      onMutate: () => queryClient.cancelQueries({ queryKey: walletKeys.all }),
      onSuccess: writeAccountsState,
    }),
  // Adds an account from another recovery phrase and selects it. The phrase is
  // this mutation's variable: the mutation leaves the cache as soon as no form
  // observes it, and a failed form resets it.
  importAccount: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'import-account'] as const,
      mutationFn: async (input: ImportAccountInput) => {
        try {
          return { status: 'added', state: await walletCore.accounts.importAccount(input) } as const
        } catch (error) {
          // A phrase already on the device is an answer to the form, not a failure to record.
          if (isRecoveryPhraseExistsError(error)) {
            return { status: 'exists', walletId: error.walletId } as const
          }

          throw error
        }
      },
      gcTime: 0,
      onMutate: () => queryClient.cancelQueries({ queryKey: walletKeys.all }),
      onSuccess: result => {
        if (result.status === 'added') writeAccountsState(result.state)
      },
    }),
  removeAccount: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'remove-account'] as const,
      mutationFn: (input: RemoveAccountInput) => walletCore.accounts.removeAccount(input),
      onMutate: () => queryClient.cancelQueries({ queryKey: walletKeys.all }),
      onSuccess: (state, { accountGroupId }) => {
        writeAccountsState(state)
        removeAccountGroupQueries([accountGroupId])
      },
      onSettled: verifySelectedAccount,
    }),
  // Removes every account of the wallet and erases its recovery phrase.
  forgetWallet: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'forget-wallet'] as const,
      mutationFn: (input: RemoveWalletInput) => walletCore.accounts.removeWallet(input),
      onMutate: async ({ walletId }) => {
        await queryClient.cancelQueries({ queryKey: walletKeys.all })

        const before = queryClient.getQueryData(walletQueries.accounts().queryKey)

        return {
          removedIds: (before?.accountGroups ?? [])
            .filter(group => group.walletId === walletId)
            .map(group => group.id),
        }
      },
      onSuccess: (state, _input, context) => {
        writeAccountsState(state)
        removeAccountGroupQueries(context.removedIds)
      },
      onSettled: verifySelectedAccount,
    }),
  // Erases every wallet and local auth from this device; the root guard then
  // returns to onboarding.
  resetWallet: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'reset'] as const,
      mutationFn: walletSessionStore.reset,
    }),
  // Shows a network on Home beside the others of its kind, or takes it off.
  setChainShown: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'set-chain-shown'] as const,
      mutationFn: (input: SetChainShownInput) => walletCore.chains.setChainShown(input),
      onSuccess: state => {
        if (!walletCore.session.getStatus().isUnlocked) return

        queryClient.setQueryData(walletQueries.chains().queryKey, state)
      },
    }),
  // The main networks, or the test ones last turned on: never both.
  setTestNetworks: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'set-test-networks'] as const,
      mutationFn: (input: SetTestNetworksInput) => walletCore.chains.setTestNetworks(input),
      onSuccess: state => {
        if (!walletCore.session.getStatus().isUnlocked) return

        queryClient.setQueryData(walletQueries.chains().queryKey, state)
      },
    }),
  // Adding or editing a network emits no core event: the cache takes the
  // returned state. Editing a network shown changes how its data is read.
  addChain: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'add-chain'] as const,
      mutationFn: (input: AddChainInput) => walletCore.chains.addChain(input),
      onSuccess: ({ chains }) => {
        if (!walletCore.session.getStatus().isUnlocked) return

        queryClient.setQueryData(walletQueries.chains().queryKey, chains)
      },
    }),
  updateChain: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'update-chain'] as const,
      mutationFn: (input: UpdateChainInput) => walletCore.chains.updateChain(input),
      onMutate: () => queryClient.cancelQueries({ queryKey: walletKeys.all }),
      onSuccess: (state, { chain }) => {
        if (!walletCore.session.getStatus().isUnlocked) return

        queryClient.setQueryData(walletQueries.chains().queryKey, state)
        queryClient.removeQueries({
          queryKey: walletKeys.all,
          predicate: query => query.queryKey[3] === chain.id,
        })
        // The holdings read the networks shown; the core announces no edit.
        void queryClient.invalidateQueries({ queryKey: walletKeys.holdingsLists() })
      },
    }),
  // Removing the last test network shown brings back the built-in ones.
  removeChain: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'remove-chain'] as const,
      mutationFn: (input: RemoveChainInput) => walletCore.chains.removeChain(input),
      onMutate: () => queryClient.cancelQueries({ queryKey: walletKeys.all }),
      onSuccess: (state, { chainId }) => {
        if (!walletCore.session.getStatus().isUnlocked) return

        queryClient.setQueryData(walletQueries.chains().queryKey, state)
        queryClient.removeQueries({
          queryKey: walletKeys.all,
          predicate: query => query.queryKey[3] === chainId,
        })
        // The holdings read the networks shown; the core announces no removal.
        void queryClient.invalidateQueries({ queryKey: walletKeys.holdingsLists() })
      },
    }),
  // Pull to refresh: reads every source of the account now and resolves once each
  // settled. A failed source is in its state, not a rejection.
  refreshHoldings: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'refresh-holdings'] as const,
      mutationFn: (selection: HoldingsSelection) =>
        walletCore.holdings.refresh(selection.accountGroup.id),
      onSuccess: (holdings, selection) => {
        if (!walletCore.session.getStatus().isUnlocked) return

        const queryKey = holdingsKeyOf(selection)

        queryClient.setQueryData(queryKey, landHoldings(queryKey, holdings))
      },
    }),
  // Syncs and quotes the transfer at every fee speed; a review, nothing to cache.
  inspectTransfer: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'inspect-transfer'] as const,
      mutationFn: ({ scope, input }: { scope: WalletScope; input: InspectTransferInput }) =>
        walletCore.wallet.inspectTransfer(scope, input),
    }),
  // Syncs and estimates what a send-all leaves after the fee; nothing to cache.
  estimateMaxSend: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'estimate-max-send'] as const,
      mutationFn: ({ scope, input }: { scope: WalletScope; input: EstimateMaxSendInput }) =>
        walletCore.wallet.estimateMaxSend(scope, input),
    }),
  // The core sends once per `input.idempotencyKey`, so a retried mutation cannot
  // pay twice. The transfer stays pending, at the confirmed quote's amount,
  // until the scanned activity shows its txid. Balances are refetched however
  // the send ended: a failed broadcast may still have reached the network.
  sendTransfer: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'send-transfer'] as const,
      mutationFn: ({
        scope,
        input,
      }: {
        scope: WalletScope
        input: SendTransferInput
        quote: TransferQuote
        assetId: AssetId
      }) => walletCore.wallet.sendTransfer(scope, input),
      onSuccess: async ({ txid }, { quote, assetId, scope }) => {
        if (!walletCore.session.getStatus().isUnlocked) return

        await walletCore.pendingTransfers.add(
          pendingTransfersStorageKey(scope.accountGroupId, scope.chainId),
          { amount: quote.amount, assetId, createdAt: Date.now(), txid },
        )
      },
      onSettled: (_data, _error, { scope }) => {
        if (!walletCore.session.getStatus().isUnlocked) return

        void queryClient.invalidateQueries({
          queryKey: walletKeys.accountHoldings(scope.accountGroupId),
        })
      },
    }),
  // Disconnecting, or changing a session's accounts or policy, emits `accountsChanged` or
  // `dappSessionsUpdated`, which refetch the list too; settling refetches it
  // however the change ended.
  revokeDappSession: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'revoke-dapp-session'] as const,
      mutationFn: (input: { sessionId: string }) => walletCore.dappSessions.revoke(input),
      onSettled: () => invalidateDappSessions(),
    }),
  setDappSessionAccounts: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'set-dapp-session-accounts'] as const,
      mutationFn: (input: { sessionId: string; accountGroupIds: AccountGroupId[] }) =>
        walletCore.dappSessions.setAccounts(input),
      onSettled: () => invalidateDappSessions(),
    }),
  setDappSessionDefaultAccount: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'set-dapp-session-default-account'] as const,
      mutationFn: (input: { sessionId: string; accountGroupId: AccountGroupId }) =>
        walletCore.dappSessions.setDefaultAccount(input),
      onSettled: () => invalidateDappSessions(),
    }),
  setDappSessionPolicy: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'set-dapp-session-policy'] as const,
      mutationFn: (input: { sessionId: string; preApproved: Record<string, string[]> }) =>
        walletCore.dappSessions.setPolicy(input),
      onSettled: () => invalidateDappSessions(),
    }),
  releaseHeldTransaction: () =>
    mutationOptions({
      mutationKey: [...walletKeys.mutations(), 'release-held-transaction'] as const,
      mutationFn: ({ txid, ...scope }: WalletScope & { txid: string }) =>
        walletCore.wallet.heldTransactions.release(scope, txid),
      onSettled: (_data, _error, scope) =>
        queryClient.invalidateQueries({ queryKey: walletKeys.heldTransactions(scope) }),
    }),
}

/** A chain, and the scope of an account on it. */
export type ScopedChain = { chain: ChainRecord; scope: WalletScope }

/** The selected account and the networks shown, with the lists they come from. */
export type WalletSelection = {
  accountGroup: AccountGroupRecord
  accountGroups: AccountGroupRecord[]
  chains: ChainRecord[]
  /**
   * The networks shown, with the selected account on each: the main ones, or the test ones turned
   * on, maybe several of one family. In `ChainsState.selected` order; never empty.
   */
  selected: ScopedChain[]
  /** Whether the networks shown are the test ones. */
  isTest: boolean
}

function useSelectionQueries() {
  const accounts = useQuery(walletQueries.accounts())
  const chains = useQuery(walletQueries.chains())

  return { accounts, chains }
}

function toWalletSelection(
  accounts: AccountsState | undefined,
  chains: ChainsState | undefined,
): WalletSelection | null {
  if (!accounts || !chains) return null

  const accountGroup = accounts.accountGroups.find(
    group => group.id === accounts.selectedAccountGroupId,
  )

  if (!accountGroup) return null

  return {
    accountGroup,
    accountGroups: accounts.accountGroups,
    chains: chains.chains,
    isTest: chains.isTest,
    selected: chains.selected.flatMap(chainId => {
      const chain = chains.chains.find(({ id }) => id === chainId)

      return chain ? [{ chain, scope: { accountGroupId: accountGroup.id, chainId } }] : []
    }),
  }
}

/**
 * The selection for the guard that renders a branch only once it is there:
 * `null` while the accounts and networks load (`isPending`) or after they
 * failed to, which `retry` reads again.
 */
export function useWalletSelectionStatus() {
  const queries = useSelectionQueries()
  const selection = toWalletSelection(queries.accounts.data, queries.chains.data)
  const isPending = queries.accounts.isPending || queries.chains.isPending

  return {
    selection,
    isPending,
    retry: () => {
      void queries.accounts.refetch()
      void queries.chains.refetch()
    },
  }
}

/** The selected account and the networks shown, for screens rendered inside the selection guard. */
export function useWalletSelection(): WalletSelection {
  const { accounts, chains } = useSelectionQueries()
  const selection = toWalletSelection(accounts.data, chains.data)

  if (!selection)
    throw new Error('useWalletSelection must render inside the wallet selection guard')

  return selection
}

// Core changes the cache cannot observe otherwise. A lock (and a reset) also
// emits `accountsChanged`, after the session closed: nothing is refetched
// then, the locked wallet's data leaves the cache instead.
walletCore.events.on('accountsChanged', () => {
  if (!walletCore.session.getStatus().isUnlocked) return

  void queryClient.invalidateQueries({ queryKey: walletKeys.accounts() })
  void queryClient.invalidateQueries({ queryKey: walletKeys.dappSessions() })
})
walletCore.events.on('dappSessionsUpdated', () => {
  void invalidateDappSessions()
})
walletCore.events.on('chainChanged', () => {
  void queryClient.invalidateQueries({ queryKey: walletKeys.chains() })
})
// Never emitted while locked.
walletCore.events.on('holdingsChanged', ({ accountGroupId }) => {
  if (accountGroupId === undefined) return

  void queryClient.invalidateQueries({
    queryKey: walletKeys.accountHoldings(accountGroupId as AccountGroupId),
  })
})
// Results that land after a lock must not write the locked wallet's data back.
// The session opens go with them (they are under `walletKeys.all`).
walletCore.session.onLocked(() => {
  queryClient.removeQueries({ queryKey: walletKeys.all })

  const mutationCache = queryClient.getMutationCache()

  for (const mutation of mutationCache.findAll({ mutationKey: walletKeys.all })) {
    mutationCache.remove(mutation)
  }
})
// An open's outcome belongs to the local-auth pass that started it. A session
// that never opened locks only local auth (going to the background), which
// `onLocked` does not report: once local auth is owed again, a finished open
// leaves too, so the gate after the next pass never shows the earlier outcome.
localAuthStore.useLocalAuthStore.subscribe(() => {
  if (localAuthStore.getCurrentLocalAuthAction() === null) return

  const mutationCache = queryClient.getMutationCache()

  for (const mutation of mutationCache.findAll({ mutationKey: walletKeys.openSession() })) {
    if (mutation.state.status !== 'pending') mutationCache.remove(mutation)
  }
})
walletCore.pendingTransfers.subscribe(() => {
  void queryClient.invalidateQueries({ queryKey: walletKeys.pendingTransferLists() })
})

// A transfer sent from this app stops being pending once the scan shows its
// txid. Pruning waits until the activity pages are in the cache: pruned any
// earlier, the txid would briefly vanish from Pending before the history shows it.
queryClient.getQueryCache().subscribe(event => {
  if (event.type !== 'updated' || event.action.type !== 'success') return

  const [, , accountGroupId, chainId] = event.query.queryKey
  const activityKey = walletKeys.activities()

  if (!activityKey.every((part, index) => event.query.queryKey[index] === part)) return

  const data = event.query.state.data as InfiniteData<ActivityPage> | undefined

  if (!data) return

  const storageKey = pendingTransfersStorageKey(
    accountGroupId as AccountGroupId,
    chainId as ChainId,
  )

  for (const page of data.pages) {
    for (const entry of page.items) void walletCore.pendingTransfers.remove(storageKey, entry.txid)
  }
})
