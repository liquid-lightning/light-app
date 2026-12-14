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
  scopes: Record<ChainId, DappSessionChainScope>
  createdAt: TimestampMs
  updatedAt: TimestampMs
  /** Last use plus the session lifetime. */
  expiresAt: TimestampMs
}

export function isLiveDappSession(session: DappSessionRecord, now: number): boolean {
  return session.expiresAt > now
}
