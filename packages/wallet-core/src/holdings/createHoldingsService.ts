import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainRecord } from '../chains/ChainRecord'
import type { Logger, WalletEvents } from '../ports'
import {
  type AccountHoldings,
  HOLDING_SOURCES,
  type HoldingSource,
  type HoldingsService,
} from './contract'
import type { HoldingsScope, HoldingsSources, SourceRead, SourceReads } from './holdingsSource'
import { mergeHoldings } from './mergeHoldings'

export type HoldingsServiceDependencies = {
  events: WalletEvents
  logger: Logger
  isUnlocked: () => boolean
  /** The session's lock (and reset) announcement. */
  onLocked: (listener: () => void) => () => void
  /** The networks shown, in the order of `ChainsState.selected`. Rejects while locked. */
  selectedChains: () => Promise<readonly ChainRecord[]>
  sources: HoldingsSources
}

/**
 * The account's holdings on every network shown, composed of its sources. Each source
 * reads and refreshes on its own; `holdingsChanged` fires whenever one's read of the account
 * changed, after a selection change and after `lightningChanged`.
 */
export function createHoldingsService({
  events,
  isUnlocked,
  logger,
  onLocked,
  selectedChains,
  sources,
}: HoldingsServiceDependencies): Pick<HoldingsService, 'get' | 'refresh'> & {
  /** Forgets the reads of a removed account group. */
  purgeAccount: (accountGroupId: AccountGroupId) => void
} {
  const log = logger.child({ module: 'holdings' })
  // The accounts read since the unlock: a selection change concerns each of them.
  const readAccounts = new Set<string>()

  /** Tells the app; a failing listener is only logged, as the read it announces stands. */
  const changed = (accountGroupId: string): void => {
    if (!isUnlocked()) return

    try {
      events.emit('holdingsChanged', { accountGroupId })
    } catch (error) {
      log.warn('A holdingsChanged listener failed', { error })
    }
  }

  const holdingsOf = async (
    accountGroupId: AccountGroupId,
    read: <S extends HoldingSource>(
      source: S,
      scope: HoldingsScope,
    ) => Promise<SourceRead<S> | null>,
  ): Promise<AccountHoldings> => {
    const chains = await selectedChains()

    readAccounts.add(accountGroupId)

    const chainReads = await Promise.all(
      chains.map(async chain => {
        const scope = { accountGroupId, chain }
        const reads = await Promise.all(
          HOLDING_SOURCES.map(async source => [source, await read(source, scope)] as const),
        )

        // One entry per source, each its own source's read.
        return { chain, reads: Object.fromEntries(reads) as SourceReads }
      }),
    )

    return mergeHoldings(accountGroupId, chainReads, sources)
  }

  for (const source of HOLDING_SOURCES) {
    sources[source].onChanged(({ accountGroupId }) => changed(accountGroupId))
  }

  events.on('chainChanged', () => {
    for (const accountGroupId of readAccounts) changed(accountGroupId)
  })

  onLocked(() => {
    readAccounts.clear()

    for (const source of HOLDING_SOURCES) sources[source].clear?.()
  })

  return {
    get: accountGroupId =>
      holdingsOf(accountGroupId, (source, scope) => sources[source].get(scope)),
    purgeAccount(accountGroupId) {
      readAccounts.delete(accountGroupId)

      for (const source of HOLDING_SOURCES) sources[source].purgeAccount?.(accountGroupId)
    },
    refresh: accountGroupId =>
      holdingsOf(accountGroupId, (source, scope) => sources[source].refresh(scope)),
  }
}
