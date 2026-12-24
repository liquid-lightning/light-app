import type { DappRequester } from '../../../dapps/contract'
import type { AccountGroupId, ChainId, DappSessionId } from './identifiers'
import type { TimestampMs } from './time'

/** What a session may do on one chain (a CAIP-217 scope object, as the wallet keeps it). */
export type DappSessionChainScope = {
  /** Per authorized method: whether it runs without asking (a pre-approved read). */
  methods: Record<string, boolean>
  notifications: string[]
}

/** One CAIP-25 session; its `id` is the CAIP-171 `sessionId` the dapp holds. */
export type DappSessionRecord = {
  id: DappSessionId
  /** Who created the session; its requests are shown as this requester's. */
  requester: DappRequester
  accountGroupIds: AccountGroupId[]
  /**
   * The account a request that names none runs on, one of `accountGroupIds`. Sessions stored
   * before it existed have none: the account selected in the wallet stands in.
   */
  defaultAccountGroupId?: AccountGroupId
  scopes: Record<ChainId, DappSessionChainScope>
  createdAt: TimestampMs
  updatedAt: TimestampMs
  /** Last use plus the session lifetime. */
  expiresAt: TimestampMs
}

/** `session` holding `accountGroupIds`; a default account that is not among them is dropped. */
export function withDappSessionAccounts<
  T extends Pick<DappSessionRecord, 'accountGroupIds' | 'defaultAccountGroupId'>,
>(
  { defaultAccountGroupId: _previous, ...session }: T,
  accountGroupIds: readonly AccountGroupId[],
  defaultAccountGroupId: AccountGroupId | undefined,
) {
  return {
    ...session,
    accountGroupIds: [...new Set(accountGroupIds)],
    ...(defaultAccountGroupId !== undefined &&
      accountGroupIds.includes(defaultAccountGroupId) && { defaultAccountGroupId }),
  }
}

export function isLiveDappSession(session: DappSessionRecord, now: number): boolean {
  return session.expiresAt > now
}
